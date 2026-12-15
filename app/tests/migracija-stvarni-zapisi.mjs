// Node test migracije nad zapisima koje su napravile STVARNE ranije verzije (2.0, 2.0.1, 2.0.2, 2.0.3) kroz svoj
// korisnički interfejs, i zapisima iz v1 (localStorage) koje je prenijela 2.0. Snimak: tests/fixtures/zapisi-starih-verzija.json
// (napravljen Playwright testom migration-e2e.mjs). Sintetičke slike; nije klinička validacija.
import fs from 'node:fs';
import { migrateEntries, migrateEntry, sanitizeEntry, SCHEMA, APP_VERSION, RULES_VERSION } from '../js/data.js';
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/zapisi-starih-verzija.json', import.meta.url), 'utf8'));
const ok = (c, m) => { if (!c) throw new Error(m); };
const strip = e => { const x = sanitizeEntry(e); for (const k of ['level', 'kind', 'algo', 'created', 'orig', 'history', 'schema']) delete x[k]; return x; };
export function migrationFixtureTests() {
  const out = [];
  const T = (name, fn) => { const t0 = Date.now(); try { fn(); out.push({ kind: 'podaci', suite: 'Migracija: zapisi stvarnih ranijih verzija', name, pass: true, ms: Date.now() - t0 }); } catch (e) { out.push({ kind: 'podaci', suite: 'Migracija: zapisi stvarnih ranijih verzija', name, pass: false, err: e.message, ms: Date.now() - t0 }); } };
  for (const [ver, list] of Object.entries(fx)) {
    if (!list.length) continue;
    T(`${ver}: ${list.length} zapisa — bez gubitka, bez duplikata, original sačuvan, foto nikad nivo 0`, () => {
      const m = migrateEntries(list, { now: 1 });
      ok(m.count.checked === list.length && m.count.invalid === 0, JSON.stringify(m.count));
      const byId = new Map(list.map(e => [e.id, e]));
      const written = new Map(m.write.map(e => [e.id, e]));
      ok(written.size === m.write.length, 'duplikati');
      for (const raw of list) {
        const e = written.get(raw.id) || sanitizeEntry(raw);
        ok(JSON.stringify(strip(e)) === JSON.stringify(strip(raw)), 'izmijenjeni podaci ' + raw.id);
        ok(e.schema === SCHEMA && e.algo.app === APP_VERSION && e.algo.rules === RULES_VERSION, 'oznaka verzije');
        ok(e.orig.level === (raw.orig ? raw.orig.level : raw.level ?? null) && e.orig.kind === (raw.orig ? raw.orig.kind : raw.kind ?? null), 'orig ' + raw.id);
        if (e.color.source === 'foto') ok(e.level !== 0, 'foto sa nivoom 0: ' + raw.id);
        ok(e.history.length === ((e.level !== raw.level || e.kind !== raw.kind) ? 1 : 0), 'istorija ' + raw.id);
      }
      const again = migrateEntries(m.write.concat(list.filter(r => !written.has(r.id))), { now: 2 });
      ok(again.write.length === 0 || again.count.current === list.length, 'ponovna migracija mijenja: ' + JSON.stringify(again.count));
      ok(byId.size === list.length, 'ulaz ima duplikate');
    });
  }
  T('Ručno upisani nivo bez promjene drugih podataka se ne gubi u istoriji', () => {
    const raw = fx.v200.find(e => e.kind === 'uobicajeno_foto'); ok(raw, 'nema primjera');
    const r = migrateEntry(raw, { now: 3 }); ok(r.entry.history[0].from.level === 0 && r.entry.history[0].from.kind === 'uobicajeno_foto', JSON.stringify(r.entry.history));
  });
  return out;
}
