// Lokalno čuvanje: IndexedDB (dnevnik i podešavanja), migracija iz v1 (localStorage), šifrovana kopija (Web Crypto).
// Ništa se ne šalje van uređaja.

import { sanitizeEntry, migrateV1, APP_ID, SCHEMA } from './data.js';

const DB_NAME = 'provjera-stolice', DB_VER = 1;
const V1_KEY = 'stolica.istorija.v1', V1_COUNTRY = 'stolica.drzava';

function req2p(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

function openDB() {
  return new Promise((res, rej) => {
    let r;
    try { r = indexedDB.open(DB_NAME, DB_VER); } catch (e) { rej(e); return; }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
    setTimeout(() => rej(new Error('timeout')), 5000);
  });
}

class IDBStore {
  constructor(db) { this.db = db; this.persistent = true; }
  tx(store, mode = 'readonly') { return this.db.transaction(store, mode).objectStore(store); }
  async all() {
    const raw = await req2p(this.tx('entries').getAll());
    const out = [];
    for (const e of raw) { const s = sanitizeEntry(e); if (s) out.push(s); } // oštećeni zapisi se preskaču
    return out;
  }
  put(e) { return req2p(this.tx('entries', 'readwrite').put(e)); }
  del(id) { return req2p(this.tx('entries', 'readwrite').delete(id)); }
  async getMeta(k) { const r = await req2p(this.tx('meta').get(k)); return r ? r.v : undefined; }
  setMeta(k, v) { return req2p(this.tx('meta', 'readwrite').put({ k, v })); }
  async wipe() {
    await req2p(this.tx('entries', 'readwrite').clear());
    await req2p(this.tx('meta', 'readwrite').clear());
  }
}

class MemStore {
  constructor() { this.e = new Map(); this.m = new Map(); this.persistent = false; }
  async all() { return [...this.e.values()]; }
  async put(e) { this.e.set(e.id, e); }
  async del(id) { this.e.delete(id); }
  async getMeta(k) { return this.m.get(k); }
  async setMeta(k, v) { this.m.set(k, v); }
  async wipe() { this.e.clear(); this.m.clear(); }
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

export async function wipeEverything(store) {
  await store.wipe();
  for (const k of [V1_KEY, V1_COUNTRY, 'provjera.tema']) lsDel(k);
  try { if (store.db) { store.db.close(); await req2p(indexedDB.deleteDatabase(DB_NAME)); } } catch (e) { /* ignore */ }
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
