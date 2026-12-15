// Lokalno čuvanje: IndexedDB (dnevnik i podešavanja), migracija iz v1 (localStorage), šifrovana kopija (Web Crypto).
// Ništa se ne šalje van uređaja.

import { sanitizeEntry, migrateV1, migrateEntries, scrubEntryFromMeta, entryFingerprint, APP_ID, SCHEMA, RULES_VERSION, APP_VERSION } from './data.js';

const DB_NAME = 'provjera-stolice', DB_VER = 1;
const V1_KEY = 'stolica.istorija.v1', V1_COUNTRY = 'stolica.drzava';

// 2.0.5: upis/brisanje se smatra uspješnim tek kad se CIJELA transakcija potvrdi (oncomplete), ne kad uspije
// pojedinačni zahtjev: transakcija se poslije toga još može prekinuti (npr. kvota, greška diska, abort).
// fn(tx) postavlja zahtjeve i može vratiti funkciju koja daje rezultat poslije potvrde.
function runTx(db, stores, mode, fn) {
  return new Promise((res, rej) => {
    let tx, get;
    try { tx = db.transaction(stores, mode); get = fn(tx); } catch (e) { rej(e); return; }
    tx.oncomplete = () => res(typeof get === 'function' ? get() : undefined);
    tx.onerror = () => rej(tx.error || new Error('transaction error'));
    tx.onabort = () => rej(tx.error || new DOMException('Transakcija je prekinuta', 'AbortError'));
  });
}

// 2.1.1: obavještenja o promjeni baze iz drugog taba (brisanje svih podataka, nova verzija baze).
const listeners = new Set();
let channel = null;
try { channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(DB_NAME) : null; } catch (e) { channel = null; }
if (channel) channel.onmessage = ev => { if (ev && ev.data && ev.data.type === 'wiped') externalChange('wiped'); };
function externalChange(kind) { for (const fn of listeners) { try { fn(kind); } catch (e) { /* */ } } }
export function onExternalChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function openDB() {
  return new Promise((res, rej) => {
    let r;
    try { r = indexedDB.open(DB_NAME, DB_VER); } catch (e) { rej(e); return; }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => {
      const db = r.result;
      // 2.1.1: drugi tab briše bazu (ili je otvara novom verzijom): ova veza se odmah zatvara, da brisanje
      // ne bi bilo blokirano, a aplikacija se obavještava da ponovo učita stanje.
      db.onversionchange = () => { try { db.close(); } catch (e) { /* */ } externalChange('versionchange'); };
      res(db);
    };
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
    setTimeout(() => rej(new Error('timeout')), 5000);
  });
}

class IDBStore {
  constructor(db) { this.db = db; this.persistent = true; }
  async all() {
    let q; const raw = await runTx(this.db, 'entries', 'readonly', tx => { q = tx.objectStore('entries').getAll(); return () => q.result; });
    const out = [];
    for (const e of raw) { const s = e && typeof e.id === 'string' && Number.isFinite(e.ts) ? sanitizeEntry(e) : null; if (s) out.push(s); } // oštećeni zapisi (i bez id-ja ili vremena) se preskaču, ali ostaju u bazi
    return out;
  }
  async getEntry(id) { let q; const r = await runTx(this.db, 'entries', 'readonly', tx => { q = tx.objectStore('entries').get(id); return () => q.result; }); return r && typeof r.id === 'string' && Number.isFinite(r.ts) ? sanitizeEntry(r) : null; }
  put(e) { return runTx(this.db, 'entries', 'readwrite', tx => { tx.objectStore('entries').put(e); }); }
  // 2.1.0: uslovni upis za istovremene izmjene iz dva taba. Upisuje e samo ako je zapis u bazi i dalje onakav
  // kakav je ovaj tab vidio (expected = entryFingerprint tog zapisa, ili null = zapis ne smije postojati).
  // Čitanje i upis su u JEDNOJ readwrite transakciji, pa drugi tab ne može upisati između njih.
  // Vraća { ok: true } ili { ok: false, reason: 'changed' | 'deleted' | 'exists' }; kod sukoba ništa se ne upisuje.
  putIf(e, expected) {
    let res = { ok: true };
    return runTx(this.db, 'entries', 'readwrite', tx => {
      const os = tx.objectStore('entries'), g = os.get(e.id);
      g.onsuccess = () => {
        const raw = g.result, cur = raw && typeof raw.id === 'string' && Number.isFinite(raw.ts) ? entryFingerprint(raw) : (raw ? '#corrupt' : null);
        if (cur === expected) os.put(e);
        else res = { ok: false, reason: expected == null ? 'exists' : cur == null ? 'deleted' : 'changed' };
      };
      return () => res;
    });
  }
  // 2.0.5: brisanje jednog zapisa u JEDNOJ transakciji nad 'entries' i 'meta': zapis se uklanja i iz interne
  // rezervne kopije migracije (backup-before-rules-*) i iz dnevnika migracije. Vraća broj uklonjenih kopija.
  del(id) {
    let copies = 0;
    return runTx(this.db, ['entries', 'meta'], 'readwrite', tx => {
      tx.objectStore('entries').delete(id);
      const ms = tx.objectStore('meta'), cur = ms.openCursor();
      cur.onsuccess = () => {
        const c = cur.result; if (!c) return;
        const r = scrubEntryFromMeta(c.value && c.value.k, c.value && c.value.v, id);
        if (r) { copies += r.removed; if (r.drop) c.delete(); else c.update({ k: c.value.k, v: r.v }); }
        c.continue();
      };
      return () => ({ copies });
    });
  }
  async getMeta(k) { let q; const r = await runTx(this.db, 'meta', 'readonly', tx => { q = tx.objectStore('meta').get(k); return () => q.result; }); return r ? r.v : undefined; }
  setMeta(k, v) { return runTx(this.db, 'meta', 'readwrite', tx => { tx.objectStore('meta').put({ k, v }); }); }
  // 2.1.1: uvoz u JEDNOJ readwrite transakciji. Zapis se dodaje samo ako u bazi ne postoji zapis sa istim id-jem
  // (provjera i upis su u istoj transakciji, pa zapis koji je drugi tab u međuvremenu sačuvao ne može biti
  // prepisan). Ili se upiše sve, ili ništa. Vraća { added: [zapisi], existing: broj }.
  importNew(entries) {
    const added = []; let existing = 0;
    return runTx(this.db, 'entries', 'readwrite', tx => {
      const os = tx.objectStore('entries'), seen = new Set();
      for (const e of entries) {
        if (seen.has(e.id)) { existing++; continue; } // duplikat u istom pozivu: važi prvi
        seen.add(e.id);
        const g = os.getKey(e.id);
        g.onsuccess = () => { if (g.result === undefined) { os.put(e); added.push(e); } else existing++; };
      }
      return () => ({ added, existing });
    });
  }
  wipe() { return runTx(this.db, ['entries', 'meta'], 'readwrite', tx => { tx.objectStore('entries').clear(); tx.objectStore('meta').clear(); }); }
  // Migracija (2.0.4) u JEDNOJ transakciji nad 'entries' i 'meta': ili se upiše sve, ili ništa.
  // Sva obrada je sinhrona unutar povratnih poziva, da transakcija ne bi bila automatski zatvorena.
  migrate(opts) {
    return new Promise((res, rej) => {
      const tx = this.db.transaction(['entries', 'meta'], 'readwrite');
      const es = tx.objectStore('entries'), ms = tx.objectStore('meta');
      let result = null;
      const bkKey = 'backup-before-rules-' + RULES_VERSION;
      const r = es.getAll();
      r.onsuccess = () => {
        const raw = r.result;
        const m = migrateEntries(raw, opts);
        result = m.count;
        if (!m.write.length) return;
        const b = ms.get(bkKey);
        b.onsuccess = () => {
          // Kopija originalnih zapisa prije prve migracije na ova pravila (ne prepisuje se pri ponovnom pokretanju).
          if (!b.result) ms.put({ k: bkKey, v: { at: opts.now, app: APP_VERSION, rules: RULES_VERSION, entries: raw } });
          for (const e of m.write) es.put(e);
          const l = ms.get('migrations');
          l.onsuccess = () => {
            const prev = Array.isArray(l.result && l.result.v) ? l.result.v : [];
            ms.put({ k: 'migrations', v: [...prev, { at: opts.now, app: APP_VERSION, rules: RULES_VERSION, schema: SCHEMA, ...m.count, log: m.log.slice(0, 500) }].slice(-20) });
          };
        };
      };
      tx.oncomplete = () => res(result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new Error('abort'));
    });
  }
}

export class MemStore {
  constructor() { this.e = new Map(); this.m = new Map(); this.persistent = false; }
  async all() { return [...this.e.values()]; }
  async getEntry(id) { return this.e.get(id) || null; }
  async put(e) { this.e.set(e.id, e); }
  async putIf(e, expected) {
    const cur = entryFingerprint(this.e.get(e.id) || null);
    if (cur !== expected) return { ok: false, reason: expected == null ? 'exists' : cur == null ? 'deleted' : 'changed' };
    this.e.set(e.id, e); return { ok: true };
  }
  async del(id) {
    this.e.delete(id); let copies = 0;
    for (const [k, v] of [...this.m]) { const r = scrubEntryFromMeta(k, v, id); if (r) { copies += r.removed; if (r.drop) this.m.delete(k); else this.m.set(k, r.v); } }
    return { copies };
  }
  async getMeta(k) { return this.m.get(k); }
  async setMeta(k, v) { this.m.set(k, v); }
  async importNew(entries) { const added = []; let existing = 0; for (const e of entries) { if (this.e.has(e.id)) existing++; else { this.e.set(e.id, e); added.push(e); } } return { added, existing }; }
  async wipe() { this.e.clear(); this.m.clear(); }
  async migrate(opts) { const m = migrateEntries([...this.e.values()], opts); for (const e of m.write) this.e.set(e.id, e); return m.count; }
}

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

// Otvara skladište i prenosi stare podatke. Vraća { store, migrated, country }.
export async function openStore() {
  let store;
  try { store = new IDBStore(await openDB()); } catch (e) { store = new MemStore(); }
  let migrated = 0, country = null;
  try {
    const done = await store.getMeta('migratedV1');
    const raw = lsGet(V1_KEY);
    if (!done && raw != null) {
      const m = migrateV1(raw);
      for (const e of m.entries) await store.put(e);
      migrated = m.entries.length;
      if (store.persistent) {
        await store.setMeta('migratedV1', { at: Date.now(), n: migrated, skipped: m.skipped, error: m.error || null });
        lsDel(V1_KEY); // stari zapis se briše tek nakon uspješnog prenosa
      }
    }
    const c = lsGet(V1_COUNTRY);
    if (c != null) { country = Number(c); if (store.persistent) lsDel(V1_COUNTRY); }
  } catch (e) { /* migracija nije uspjela: stari podaci ostaju netaknuti u localStorage */ }
  return { store, migrated, country };
}

// Pokreće se pri svakom otvaranju aplikacije; zapisi koji su već po aktuelnim pravilima se ne diraju.
export async function migrateStore(store, age, now = Date.now()) {
  try { return await store.migrate({ age, now }); } catch (e) { return { error: String(e && e.message || e) }; }
}

// 2.1.1: podaci se prvo brišu u jednoj transakciji (to važi odmah, i za druge tabove). Zatim se ostale kartice
// obavijeste (BroadcastChannel; versionchange ih i bez toga zatvara) i baza se briše. Ako je brisanje baze
// blokirano otvorenom vezom u drugom tabu, ne čeka se beskonačno: podaci su već obrisani, a baza se ukloni
// čim se druga veza zatvori. Vraća { deleted: true | 'pending' }.
export async function wipeEverything(store) {
  await store.wipe();
  for (const k of [V1_KEY, V1_COUNTRY, 'provjera.tema']) lsDel(k);
  try { if (channel) channel.postMessage({ type: 'wiped' }); } catch (e) { /* */ }
  let deleted = true;
  try {
    if (store.db) {
      store.db.onversionchange = null; store.db.close();
      deleted = await new Promise(res => {
        let r; try { r = indexedDB.deleteDatabase(DB_NAME); } catch (e) { res(false); return; }
        r.onsuccess = () => res(true); r.onerror = () => res(false);
        r.onblocked = () => setTimeout(() => res('pending'), 1500);
        setTimeout(() => res('pending'), 4000);
      });
    }
  } catch (e) { deleted = false; }
  return { deleted };
  // Keš aplikacije (sw.js) sadrži samo programske fajlove, ne lične podatke, pa ostaje za rad bez interneta.
}

// ---------- Šifrovana rezervna kopija ----------
const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const cryptoAvailable = () => !!(globalThis.crypto && crypto.subtle);
const ITER = 600000;

async function deriveKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptBackup(json, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pw, salt, ITER);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
  return JSON.stringify({ app: APP_ID, kind: 'encrypted-backup', v: 1, schema: SCHEMA,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: ITER, salt: b64(salt) }, cipher: { name: 'AES-GCM', iv: b64(iv) }, data: b64(ct) });
}
export async function decryptBackup(o, pw) {
  if (!o || o.kind !== 'encrypted-backup' || !o.kdf || !o.cipher) throw new Error('format');
  const iter = Math.min(5e6, Math.max(1e5, Number(o.kdf.iter) || ITER));
  const key = await deriveKey(pw, unb64(o.kdf.salt), iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.cipher.iv) }, key, unb64(o.data));
  return new TextDecoder().decode(pt);
}
