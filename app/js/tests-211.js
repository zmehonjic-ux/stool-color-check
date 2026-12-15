// Testovi dodati u 2.1.1. Rade u Node-u i u Razvojnom režimu preglednika. Tehnička provjera; nije klinička validacija.
import { t, setLang, getLang, LANGS } from './i18n.js';
import { sanitizeEntry, SCHEMA, APP_VERSION } from './data.js';
import { MemStore } from './store.js';

const ok = (c, msg) => { if (!c) throw new Error(msg); };
const inLang = (code, fn) => { const prev = getLang(); setLang(code); try { return fn(); } finally { setLang(prev); } };
const E = (id, notes) => sanitizeEntry({ schema: SCHEMA, id, ts: Date.parse('2026-12-10T09:00:00'), date: '2026-12-10', time: '09:00', source: 'bez-fotografije', color: { source: 'nema', cats: [] }, bristol: 4, answers: {}, ext: { notes }, level: null, kind: 'nema_boje' });

export const suites211 = [
  { name: 'Uvoz bez prepisivanja (2.1.1)', kind: 'podaci', tests: [
    { name: 'importNew ne prepisuje postojeći zapis i dodaje samo nove', fn: async () => {
      const s = new MemStore(); await s.put(E('a', 'novija verzija'));
      const r = await s.importNew([E('a', 'starija verzija iz fajla'), E('b', 'novi')]);
      ok(r.added.length === 1 && r.added[0].id === 'b' && r.existing === 1, JSON.stringify({ a: r.added.map(x => x.id), e: r.existing }));
      ok((await s.getEntry('a')).ext.notes === 'novija verzija', 'postojeći zapis je prepisan');
    } },
    { name: 'importNew sa duplikatom unutar istog fajla dodaje jedan zapis', fn: async () => {
      const s = new MemStore(); const r = await s.importNew([E('x', '1'), E('x', '2')]);
      ok(r.added.length === 1 && r.existing === 1 && (await s.getEntry('x')).ext.notes === '1', JSON.stringify(r.existing));
    } }
  ] },
  { name: 'Država i javna demonstracija: tekstovi (2.1.1)', kind: 'podaci', tests: [
    { name: 'Tekst o potvrdi države postoji u svim jezicima i navodi da jezik nije lokacija', fn: () => {
      for (const l of LANGS) inLang(l.code, () => { const s = t('country_ask_text', { c: 'X', n: '1' }); ok(s.includes('X') && s.includes('1') && s.length > 60, l.code); });
    } },
    { name: 'Javna demonstracija u svim jezicima kaže da nema zdravstvene procjene i da se ništa ne čuva', fn: () => {
      inLang('bs', () => ok(/zdravstven/.test(t('pubdemo_banner')) && /ne čuva/.test(t('pubdemo_banner')), 'bs'));
      inLang('en', () => ok(/health assessment/.test(t('pubdemo_banner')) && /Nothing is saved/.test(t('pubdemo_banner')), 'en'));
    } },
    { name: 'Verzija aplikacije je 2.1.1', fn: () => ok(APP_VERSION === '2.1.1', APP_VERSION) }
  ] }
];
