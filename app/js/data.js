// Struktura zapisa dnevnika (verzionisana), provjera i čišćenje podataka, izvoz, statistika.
// Čiste funkcije, bez DOM-a i IndexedDB-a.

import { CAT_KEYS, isSus } from './color.js';
import { EMERGENCY, ANS, EXTENDED, DURATIONS, consecutiveDays, decide, RULES_VERSION } from './rules.js';

export const SCHEMA = 3; // 3: verzija algoritma, prvobitna preporuka, istorija promjena, geometrija (2.0.4)
export const APP_VERSION = '2.1.1';
export { RULES_VERSION };
export const APP_ID = 'provjera-stolice';

// ---------- Datumi (uvijek lokalni kalendarski dan) ----------
const pad = n => String(n).padStart(2, '0');
export const localDate = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const localTime = (t = Date.now()) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s && +s.slice(0, 4) >= 100;
}
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const addDays = (s, n) => { const t = new Date((dayNum(s) + n) * 864e5); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
// 2.1.0: formatiranje datuma zavisi od jezika i premješteno je u i18n.js; ovdje se samo prosljeđuje.
export { fmtDate } from './i18n.js';

export function newId() {
  try { if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* ignore */ }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// ---------- Provjera i čišćenje (za čitanje iz baze i uvoz) ----------
const str = (v, max = 2000) => typeof v === 'string' ? v.slice(0, max) : '';
const oneOf = (v, list) => list.includes(v) ? v : null;
const num = (v, lo, hi) => { const n = Number(v); return v === '' || v == null || !isFinite(n) ? null : Math.min(hi, Math.max(lo, n)); };

export function sanitizeEntry(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const ts = num(e.ts, 0, 8.64e15) ?? Date.now();
  const out = {
    schema: SCHEMA,
    id: str(e.id, 80) || newId(),
    ts,
    date: isDate(e.date) ? e.date : localDate(ts),
    time: isTime(e.time) ? e.time : localTime(ts),
    source: oneOf(e.source, ['provjera', 'bez-fotografije', 'migracija-v1', 'uvoz']) || 'provjera',
    color: { source: 'nema', grade: null, coverage: null, confirmed: 0, cats: [], regions: [] },
    bristol: num(e.bristol, 1, 7),
    answers: {},
    ext: {},
    level: num(e.level, 0, 4),
    kind: str(e.kind, 30),
    edited: !!e.edited,
    algo: cleanAlgo(e.algo),
    created: cleanAlgo(e.created),
    orig: cleanOrig(e.orig),
    history: Array.isArray(e.history) ? e.history.slice(-HISTORY_MAX).map(cleanHist).filter(Boolean) : []
  };
  if (out.bristol != null) out.bristol = Math.round(out.bristol);
  if (out.level != null) out.level = Math.round(out.level);
  const c = e.color && typeof e.color === 'object' ? e.color : {};
  out.color.source = oneOf(c.source, ['foto', 'opis', 'nema']) || 'nema';
  out.color.grade = oneOf(c.grade, ['dobar', 'ogranicen', 'nedovoljan']);
  out.color.coverage = out.color.source === 'foto' ? oneOf(c.coverage, ['nema', 'djelimicna', 'dovoljna']) : null;
  out.color.confirmed = out.color.source === 'foto' ? (num(c.confirmed, 0, 20) ?? 0) : 0;
  const g = c.geo && typeof c.geo === 'object' ? c.geo : null;
  out.color.geo = out.color.source === 'foto' && g ? { photoPct: num(g.photoPct, 0, 100), overlapPct: num(g.overlapPct, 0, 100), objectPct: num(g.objectPct, 0, 100) } : null;
  out.color.cats = Array.isArray(c.cats) ? [...new Set(c.cats.filter(k => CAT_KEYS.includes(k)))].slice(0, 10) : [];
  out.color.regions = Array.isArray(c.regions) ? c.regions.slice(0, 20).map(r => ({
    cat: oneOf(r && r.cat, CAT_KEYS), grade: oneOf(r && r.grade, ['dobar', 'ogranicen', 'nedovoljan']),
    hex: typeof (r && r.hex) === 'string' && /^#[0-9a-f]{6}$/i.test(r.hex) ? r.hex : null,
    lab: r && r.lab && ['L', 'a', 'b'].every(k => isFinite(r.lab[k])) ? { L: +(+r.lab.L).toFixed(1), a: +(+r.lab.a).toFixed(1), b: +(+r.lab.b).toFixed(1) } : null,
    stool: oneOf(r && r.stool, ['da', 'nesig'])
  })) : [];
  const a = e.answers && typeof e.answers === 'object' ? e.answers : {};
  for (const [k, v] of Object.entries(a)) if (/^[ecs]_[a-z]+$/.test(k) && ANS.includes(v)) out.answers[k] = v;
  const x = e.ext && typeof e.ext === 'object' ? e.ext : {};
  for (const [k, type] of Object.entries(EXTENDED)) {
    const v = x[k];
    if (v == null || v === '') continue;
    if (type === 'yn') { if (ANS.includes(v)) out.ext[k] = v; }
    else if (type === 'number') { const n = num(v, 0, 50); if (n != null) out.ext[k] = Math.round(n); }
    else if (type === 'scale') { const n = num(v, 0, 10); if (n != null) out.ext[k] = Math.round(n); }
    else if (type === 'duration') { if (DURATIONS.includes(v)) out.ext[k] = v; }
    else if (type === 'text') { const s = str(v, 2000); if (s) out.ext[k] = s; }
  }
  return out;
}

// ---------- Verzija algoritma i istorija preporuke (2.0.4) ----------
const HISTORY_MAX = 20;
const ver = v => typeof v === 'string' && /^[0-9][0-9a-z.\-]{0,15}$/i.test(v) ? v : null;
function cleanAlgo(a) {
  if (!a || typeof a !== 'object') return null;
  const o = { app: ver(a.app), rules: ver(a.rules) };
  if (typeof a.guess === 'string') o.guess = a.guess.slice(0, 20);
  return o.app || o.rules || o.guess ? o : null;
}
const cleanDec = d => d && typeof d === 'object' ? { level: num(d.level, 0, 4) == null ? null : Math.round(num(d.level, 0, 4)), kind: str(d.kind, 30), rules: ver(d.rules) } : null;
function cleanOrig(o) {
  if (!o || typeof o !== 'object') return null;
  return { level: num(o.level, 0, 4) == null ? null : Math.round(num(o.level, 0, 4)), kind: str(o.kind, 30), algo: cleanAlgo(o.algo), schema: num(o.schema, 0, 99), at: num(o.at, 0, 8.64e15) };
}
function cleanHist(h) {
  if (!h || typeof h !== 'object') return null;
  const from = cleanDec(h.from), to = cleanDec(h.to);
  if (!from || !to) return null;
  return { at: num(h.at, 0, 8.64e15) ?? 0, from, to, why: oneOf(h.why, ['migracija', 'uvoz', 'izmjena']) || 'migracija' };
}
// Procjena verzije za zapise iz vremena prije 2.0.4 (tada se verzija nije čuvala). Samo pomoćna oznaka.
export function inferAlgo(raw) {
  if (raw && cleanAlgo(raw.algo)) return cleanAlgo(raw.algo);
  if (raw && (raw.source === 'migracija-v1' || raw.kind === 'v1')) return { app: '1.x', rules: '1.x' };
  const k = raw && raw.kind;
  const guess = k === 'foto_bez_zakljucka' ? '2.0.3' : ['bez_prijavljenih', 'nema_podrucja', 'nema_stolice', 'nepotpuna_pokrivenost', 'samo_boja'].includes(k) ? '2.0.2-2.0.3'
    : ['uobicajeno_foto', 'uobicajeno'].includes(k) ? '2.0.0-2.0.1' : '2.0.0-2.0.3';
  return { app: null, rules: null, guess };
}
export const currentAlgo = () => ({ app: APP_VERSION, rules: RULES_VERSION });

// Ponovni izračun jednog zapisa prema aktuelnim pravilima. Čuva prvobitnu preporuku (orig, samo jednom),
// datum i verziju nastanka, i dodaje stavku istorije samo kad se preporuka stvarno promijeni.
// Idempotentno: zapis koji je već po aktuelnoj šemi i pravilima vraća se kao 'current' i ne piše se ponovo.
export function migrateEntry(raw, { age = 'odrasla', now = Date.now(), why = 'migracija', force = false } = {}) {
  // Zapis bez id-ja ili vremena nastanka se ne dira (ne "popravlja" se nagađanjem); ostaje u bazi kakav jeste.
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id || !Number.isFinite(raw.ts)) return { entry: null, status: 'invalid' };
  const e = sanitizeEntry(raw);
  if (!e) return { entry: null, status: 'invalid' };
  const before = inferAlgo(raw);
  if (!force && raw.schema === SCHEMA && before.rules === RULES_VERSION) return { entry: e, status: 'current' };
  const d = entryDecision(e, age);
  const changed = d.level !== e.level || d.kind !== e.kind;
  const orig = e.orig || { level: e.level, kind: e.kind, algo: before, schema: raw.source === 'migracija-v1' && !raw.algo ? 0 : num(raw.schema, 1, 99) ?? 1, at: e.ts };
  const history = e.history.slice();
  if (changed) history.push({ at: now, from: { level: e.level, kind: e.kind, rules: before.rules }, to: { level: d.level, kind: d.kind, rules: RULES_VERSION }, why });
  const entry = { ...e, level: d.level, kind: d.kind, algo: currentAlgo(), created: e.created || before, orig, history: history.slice(-HISTORY_MAX) };
  return { entry, status: changed ? 'changed' : 'restamped' };
}
// 2.0.5: brisanje jednog zapisa iz internih kopija u 'meta'. Čista funkcija (koriste je IDBStore i MemStore).
// backup-before-rules-*: rezervna kopija zapisa prije migracije; iz nje se uklanja zapis sa tim id-jem
// (kopija se briše cijela kad ostane prazna). migrations: dnevnik migracije; uklanjaju se stavke tog zapisa.
// Vraća null ako ključ nema kopiju tog zapisa, inače { v, removed, drop }.
export function scrubEntryFromMeta(k, v, id) {
  if (typeof k !== 'string' || !v) return null;
  if (k.startsWith('backup-before-rules-') && Array.isArray(v.entries)) {
    const kept = v.entries.filter(e => !(e && e.id === id));
    const removed = v.entries.length - kept.length;
    if (!removed) return null;
    return { v: { ...v, entries: kept }, removed, drop: kept.length === 0 };
  }
  if (k === 'migrations' && Array.isArray(v)) {
    let removed = 0;
    const out = v.map(run => {
      if (!run || !Array.isArray(run.log)) return run;
      const log = run.log.filter(x => !(x && x.id === id));
      removed += run.log.length - log.length;
      return log.length === run.log.length ? run : { ...run, log };
    });
    return removed ? { v: out, removed, drop: false } : null;
  }
  return null;
}

// 2.1.0: "otisak" zapisa za provjeru istovremenih izmjena iz dva taba. Otisak je JSON zapisa poslije
// sanitizeEntry (koji uvijek pravi ključeve istim redom), pa dva taba koja vide isti zapis dobijaju isti otisak.
// null = zapis ne postoji. Ne mijenja zapis i ne ulazi u bazu.
export const entryFingerprint = e => e ? JSON.stringify(sanitizeEntry(e)) : null;

// 2.0.5: ponovno čuvanje iste provjere (isti id) ne smije izgubiti ono što je zapis već imao:
// prvobitnu preporuku (orig), istoriju (history), verziju nastanka (created) i oznaku ručne izmjene (edited).
// Ako se preporuka promijenila u odnosu na sačuvanu, dodaje se stavka istorije 'izmjena'.
export function mergeResave(prev, next, now = Date.now()) {
  if (!prev) return next;
  const history = (prev.history || []).slice();
  if (prev.level !== next.level || prev.kind !== next.kind) history.push({ at: now, from: { level: prev.level, kind: prev.kind, rules: prev.algo && prev.algo.rules }, to: { level: next.level, kind: next.kind, rules: next.algo && next.algo.rules }, why: 'izmjena' });
  return sanitizeEntry({ ...next, orig: prev.orig || next.orig || null, created: prev.created || next.created, edited: !!(prev.edited || next.edited), history: history.slice(-HISTORY_MAX) });
}
// Migracija cijele liste (čista funkcija; store.js je izvršava u jednoj transakciji).
export function migrateEntries(rawList, opts = {}) {
  const out = [], log = [];
  const count = { checked: 0, current: 0, changed: 0, restamped: 0, invalid: 0 };
  for (const raw of rawList || []) {
    count.checked++;
    const r = migrateEntry(raw, opts);
    count[r.status]++;
    if (r.status === 'changed' || r.status === 'restamped') out.push(r.entry);
    if (r.status === 'changed') log.push({ id: r.entry.id, from: r.entry.history[r.entry.history.length - 1].from, to: r.entry.history[r.entry.history.length - 1].to });
  }
  return { write: out, log, count };
}

// Stari format (v1, localStorage 'stolica.istorija.v1'): [{t, c, b, l, demo}]
export function migrateV1(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch (e) { return { entries: [], skipped: 0, error: 'parse' }; }
  if (!Array.isArray(arr)) return { entries: [], skipped: 0, error: 'format' };
  const entries = []; let skipped = 0;
  const map = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4 };
  for (const o of arr) {
    if (!o || typeof o !== 'object' || o.demo || !isFinite(o.t)) { skipped++; continue; }
    const e = sanitizeEntry({
      id: 'v1-' + o.t, ts: o.t, source: 'migracija-v1',
      color: { source: o.c ? 'foto' : 'nema', cats: o.c ? [o.c] : [], grade: null },
      bristol: o.b, level: map[o.l] ?? null, kind: 'v1'
    });
    if (e) entries.push(e); else skipped++;
  }
  return { entries, skipped };
}

// Ponovni izračun preporuke iz sačuvanih podataka (G-05: uvezeni level/kind se ne uzimaju zdravo za gotovo).
export function entryDecision(e, age = 'odrasla') {
  const c = e.color || { source: 'nema', cats: [] }, cats = c.cats || [];
  // Sačuvani zapis ne čuva broj označenih područja; sačuvana područja (regions) su ona koja su izmjerena.
  return decide({ age, color: { ...c, cats, mainCats: cats, onlyBrown: cats.length === 1 && cats[0] === 'smeda', sus: cats.some(isSus), excludedSus: [], marked: (c.regions || []).filter(r => r.stool !== 'ne').length, excluded: (c.regions || []).filter(r => r.stool === 'ne').length },
    bristol: e.bristol, answers: e.answers || {}, ext: e.ext || {} });
}
export function recomputeEntry(e, age, why = 'uvoz') {
  const r = migrateEntry(e, { age, why, force: true });
  if (!r.entry) return { entry: null, changed: false };
  return { entry: r.entry, changed: r.status === 'changed' };
}

// ---------- Uvoz / izvoz ----------
export function toJSON(entries, now = Date.now()) {
  return JSON.stringify({ app: APP_ID, schema: SCHEMA, exported: new Date(now).toISOString(), entries }, null, 2);
}

export function parseImport(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'imp_parse' }; }
  if (o && o.kind === 'encrypted-backup') return { ok: false, encrypted: true, payload: o };
  const list = Array.isArray(o) ? o : o && Array.isArray(o.entries) ? o.entries : null;
  if (!list) return { ok: false, error: 'imp_format' };
  if (o.app && o.app !== APP_ID) return { ok: false, error: 'imp_format' };
  const entries = []; let bad = 0;
  let fixedDates = 0;
  for (const e of list.slice(0, 50000)) {
    const s = sanitizeEntry(e);
    if (!s) { bad++; continue; }
    // G-12: neispravan datum ili vrijeme se zamjenjuje vremenom iz ts, ali se broji i prijavljuje.
    if ((e.date != null && e.date !== s.date) || (e.time != null && e.time !== s.time)) fixedDates++;
    entries.push(s);
  }
  return { ok: true, entries, bad, fixedDates, truncated: Math.max(0, list.length - 50000) };
}

// CSV sa zaštitom od ubacivanja formula (=, +, -, @).
export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)) s = "'" + s;
  return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
// 2.1.0: opts.sep = separator kolona (bs ';', en ','), opts.dec = decimalni znak (bs ',', en '.').
// Bez opts izlaz je isti kao u 2.0.5 (';' i '.'). Datum i vrijeme ostaju ISO (YYYY-MM-DD, HH:MM) radi mašinskog čitanja.
export function toCSV(entries, t, opts = {}) {
  const sep = opts.sep || ';', dec = opts.dec || '.';
  const fnum = v => v.toFixed(1).replace('.', dec);
  const cols = ['date', 'time', 'color', 'grade', 'coverage', 'geo_photo', 'geo_object', 'bristol', 'level', 'algo', ...EMERGENCY, 'freq', 'mucus', 'float', 'oily', 'odor', 'strain', 'pain', 'bloat', 'incomplete', 'urgency', 'weightloss', 'duration', 'diet', 'meds', 'notes'];
  const head = cols.map(c => csvCell(t('csv_' + c))).join(sep);
  const rows = entries.map(e => cols.map(c => {
    if (c === 'color') return csvCell(e.color.cats.map(k => t('cat_' + k)).join(' + '));
    if (c === 'grade') return csvCell(e.color.grade ? t('q_' + e.color.grade) : '');
    if (c === 'coverage') return csvCell(e.color.coverage ? t('cov_' + e.color.coverage) : '');
    if (c === 'level') return csvCell(e.level == null ? '' : t('lvl' + e.level));
    if (c === 'algo') return csvCell(e.algo && e.algo.app ? `${e.algo.app} / ${e.algo.rules}` : '');
    if (c === 'geo_photo') return csvCell(e.color.geo && e.color.geo.photoPct != null ? fnum(e.color.geo.photoPct) : '');
    if (c === 'geo_object') return csvCell(e.color.geo && e.color.geo.objectPct != null ? fnum(e.color.geo.objectPct) : '');
    if (c.startsWith('e_')) return csvCell(e.answers[c] ? t('ans_' + e.answers[c]) : '');
    if (c === 'date' || c === 'time' || c === 'bristol') return csvCell(e[c]);
    const v = e.ext[c];
    if (c === 'duration') return csvCell(v ? t(v) : '');
    if (EXTENDED[c] === 'yn') return csvCell(v ? t('ans_' + v) : '');
    return csvCell(v);
  }).join(sep));
  return '﻿' + [head, ...rows].join('\r\n');
}

// ---------- Filtriranje i statistika ----------
export const SYMPTOMS = ['mucus', 'float', 'oily', 'odor', 'strain', 'bloat', 'incomplete', 'urgency', 'weightloss', 'pain5', 'susColor'];
export function hasSymptom(e, s) {
  if (s === 'pain5') return Number(e.ext.pain) >= 5;
  if (s === 'susColor') return e.color.cats.some(isSus);
  return e.ext[s] === 'da';
}
export function filterEntries(entries, f = {}) {
  return entries.filter(e =>
    (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) &&
    (!f.color || e.color.cats.includes(f.color)) &&
    (!f.bristol || e.bristol === Number(f.bristol)) &&
    (!f.symptom || hasSymptom(e, f.symptom))
  ).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

export function stats(entries, days, today = localDate()) {
  const from = addDays(today, -(days - 1));
  const list = entries.filter(e => e.date >= from && e.date <= today);
  const bristol = [0, 0, 0, 0, 0, 0, 0];
  for (const e of list) if (e.bristol) bristol[e.bristol - 1]++;
  const perDay = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i), es = list.filter(e => e.date === d);
    const reported = Math.max(0, ...es.map(e => Number(e.ext.freq) || 0));
    perDay.push({ date: d, count: Math.max(es.length, reported), entries: es.length });
  }
  const symptoms = Object.fromEntries(SYMPTOMS.map(s => [s, list.filter(e => hasSymptom(e, s)).length]));
  const colors = {};
  for (const e of list) for (const c of e.color.cats) colors[c] = (colors[c] || 0) + 1;
  const pains = list.map(e => e.ext.pain).filter(v => v != null);
  return { from, to: today, n: list.length, bristol, perDay, symptoms, colors,
    pain: pains.length ? { max: Math.max(...pains), avg: pains.reduce((a, b) => a + b, 0) / pains.length, n: pains.length } : null };
}

// Ista nebijela promjena boje 3 uzastopna kalendarska dana (stvarni zapisi, ne demonstracija).
export function repeatAlerts(entries) {
  const by = {};
  for (const e of entries) for (const c of e.color.cats) if (c !== 'smeda' && c !== 'plava') (by[c] = by[c] || []).push(e.date);
  return Object.entries(by).filter(([, ds]) => consecutiveDays(ds, 3)).map(([c]) => c);
}
