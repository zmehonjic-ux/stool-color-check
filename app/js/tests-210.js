// Testovi dodati u 2.1.0 (engleski jezik i lokalizacija). Rade u Node-u i u Razvojnom režimu preglednika.
// Provjeravaju: iste ključeve i iste {parametre} u svim rječnicima, formatiranje brojeva i datuma po jeziku,
// izbor podrazumijevanog jezika, CSV separator i jezik izvještaja. Tehnička provjera; nije klinička validacija.
import { t, setLang, getLang, LANGS, LOCALES, dict, keys, detectLang, countryFromLangs, fmtNum, fmtDate, fmtDateTime } from './i18n.js';
import { sanitizeEntry, toCSV, entryFingerprint, mergeResave, SCHEMA } from './data.js';
import { MemStore } from './store.js';
import { buildReport, reportBlocks, blocksToText } from './report.js';

const ok = (c, msg) => { if (!c) throw new Error(msg); };
const params = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
// Izvršava fn u jeziku code i uvijek vraća prethodni jezik.
const inLang = (code, fn) => { const prev = getLang(); setLang(code); try { return fn(); } finally { setLang(prev); } };
const codes = () => LANGS.map(l => l.code);

export const suites210 = [
  { name: 'Prevodi: ključevi i parametri (2.1.0)', kind: 'podaci', tests: [
    { name: 'Svaki jezik iz LANGS ima rječnik i lokalna pravila', fn: () => {
      for (const c of codes()) { ok(dict(c) && typeof dict(c) === 'object', 'nema rječnika: ' + c); ok(LOCALES[c], 'nema LOCALES: ' + c); }
      ok(LANGS.every(l => l.complete), 'svi jezici u izboru moraju biti potpuni');
    } },
    { name: 'Svi rječnici imaju potpuno iste ključeve kao bs', fn: () => {
      const base = new Set(keys());
      for (const c of codes()) {
        const d = dict(c), k = new Set(Object.keys(d));
        const missing = [...base].filter(x => !k.has(x)), extra = [...k].filter(x => !base.has(x));
        ok(!missing.length && !extra.length, `${c}: nedostaje [${missing.slice(0, 10).join(', ')}] višak [${extra.slice(0, 10).join(', ')}]`);
      }
    } },
    { name: 'Svaki prevod ima iste {parametre} kao bs', fn: () => {
      const bs = dict('bs'), bad = [];
      for (const c of codes()) for (const k of keys()) if (params(bs[k]) !== params(dict(c)[k])) bad.push(`${c}.${k}: {${params(bs[k])}} ≠ {${params(dict(c)[k])}}`);
      ok(!bad.length, bad.slice(0, 10).join('; '));
    } },
    { name: 'Nijedan prevod nije prazan i svi su tekst', fn: () => {
      const bad = [];
      for (const c of codes()) for (const k of keys()) { const v = dict(c)[k]; if (typeof v !== 'string' || !v.trim()) bad.push(c + '.' + k); }
      ok(!bad.length, bad.slice(0, 10).join(', '));
    } },
    { name: 'Liste odvojene zarezom (mjeseci, dani) imaju isti broj stavki', fn: () => {
      for (const c of codes()) {
        ok(dict(c).months.split(',').length === 12, c + ': mjeseci');
        ok(dict(c).weekdays.split(',').length === 7, c + ': dani');
      }
    } },
    { name: 'Riječ za potvrdu brisanja je ista u uputi, provjeri i poruci greške', fn: () => {
      for (const c of codes()) { const d = dict(c); ok(d.del_type.includes(d.del_word) && d.del_wrong.includes(d.del_word), c + ': ' + d.del_word); }
    } },
    { name: 'Engleski prevod ne sadrži bosanska slova ni neprevedene ključne riječi', fn: () => {
      const en = dict('en'), bad = [];
      // Dozvoljeni izuzeci su vlastita imena izvora i lijekova.
      for (const k of keys()) if (/[čćđšžČĆĐŠŽ]|\b(stolica|ljekar|boja|područje|krv)\b/i.test(en[k])) bad.push(k);
      ok(!bad.length, bad.join(', '));
    } },
    { name: 'Nazivi nivoa: engleski su različiti za svaki nivo (nema spajanja značenja)', fn: () => {
      const en = dict('en'), L = ['lvl0', 'lvl1', 'lvl2', 'lvl3', 'lvl4', 'lvlnull'].map(k => en[k]);
      ok(new Set(L).size === L.length, L.join(' | '));
    } },
    { name: 't(): zamjena parametara radi u oba jezika; nepoznat parametar ostaje vidljiv', fn: () => {
      ok(inLang('bs', () => t('step_of', { n: 2, m: 5 })) === 'Korak 2 od 5', 'bs');
      ok(inLang('en', () => t('step_of', { n: 2, m: 5 })) === 'Step 2 of 5', 'en');
      ok(inLang('en', () => t('step_of', { n: 2 })) === 'Step 2 of {m}', 'en bez m');
      ok(inLang('en', () => t('nepostojeci_kljuc')) === 'nepostojeci_kljuc', 'nepoznat ključ');
    } },
  ] },
  { name: 'Lokalizacija brojeva, datuma i jezika (2.1.0)', kind: 'podaci', tests: [
    { name: 'detectLang: bs/sr/hr/me -> bs, ostalo -> en, prazno -> bs', fn: () => {
      const cases = [[['sr-RS'], 'bs'], [['hr'], 'bs'], [['bs-BA'], 'bs'], [['sr-Latn-ME'], 'bs'], [['cnr'], 'bs'], [['en-US'], 'en'], [['de-DE'], 'en'], [['de-DE', 'hr-HR'], 'bs'], [['en-GB', 'sr'], 'en'], [[], 'bs'], [[undefined], 'bs']];
      for (const [inp, exp] of cases) ok(detectLang(inp) === exp, JSON.stringify(inp) + ' -> ' + detectLang(inp));
    } },
    { name: 'countryFromLangs: država za broj hitne pomoći iz regije jezika; bez regije null (ostaje Srbija)', fn: () => {
      const C = ['rs', 'ba', 'hr', 'me', 'mk', 'si', 'at', 'de', 'ch', 'eu', 'us', 'gb', 'au'];
      const cases = [[['en-US'], 'us'], [['en-CA'], 'us'], [['en-GB'], 'gb'], [['en-AU'], 'au'], [['fr-FR'], 'eu'], [['de-AT'], 'at'], [['sr-Latn-RS'], 'rs'], [['bs-BA'], 'ba'], [['en'], null], [['en-IN'], null], [['en', 'de-DE'], 'de'], [[], null]];
      for (const [inp, exp] of cases) ok(countryFromLangs(inp, C) === exp, JSON.stringify(inp) + ' -> ' + countryFromLangs(inp, C));
    } },
    { name: 'fmtNum: decimalni znak i hiljade po jeziku', fn: () => {
      const bsr = inLang('bs', () => [fmtNum(1234.56, 1), fmtNum(0.5, 2), fmtNum(1234567, 0), fmtNum(-3.25, 1), fmtNum(null), fmtNum(NaN)]);
      const enr = inLang('en', () => [fmtNum(1234.56, 1), fmtNum(0.5, 2), fmtNum(1234567, 0), fmtNum(-3.25, 1), fmtNum(null), fmtNum(NaN)]);
      ok(bsr.join('|') === '1.234,6|0,50|1.234.567|-3,3|—|—' || bsr.join('|') === '1.234,6|0,50|1.234.567|-3,2|—|—', 'bs ' + bsr.join('|'));
      ok(enr.join('|') === '1,234.6|0.50|1,234,567|-3.3|—|—' || enr.join('|') === '1,234.6|0.50|1,234,567|-3.2|—|—', 'en ' + enr.join('|'));
    } },
    { name: 'fmtDate i fmtDateTime: bs „15. 12. 2026.“, en „15 Dec 2026“', fn: () => {
      ok(inLang('bs', () => fmtDate('2026-12-05')) === '5. 12. 2026.', 'bs');
      ok(inLang('en', () => fmtDate('2026-12-05')) === '5 Dec 2026', 'en');
      ok(inLang('en', () => fmtDate('2026-05-01')) === '1 May 2026', 'en maj');
      const d = new Date(2026, 11, 15, 4, 7, 30);
      ok(inLang('bs', () => fmtDateTime(d)) === '15. 12. 2026. 04:07', 'bs dt ' + inLang('bs', () => fmtDateTime(d)));
      ok(inLang('en', () => fmtDateTime(d)) === '15 Dec 2026, 04:07', 'en dt ' + inLang('en', () => fmtDateTime(d)));
    } },
    { name: 'CSV: bez opcija isti format kao 2.0.5; en zarez i tačka; bs tačka-zarez i decimalni zarez', fn: () => {
      const e = sanitizeEntry({ id: 'c', ts: 1, date: '2026-12-01', time: '10:00', color: { source: 'foto', grade: 'dobar', cats: ['smeda'], geo: { photoPct: 12.34, overlapPct: 0, objectPct: null } } });
      const def = toCSV([e], k => k), en = inLang('en', () => toCSV([e], t, { sep: LOCALES.en.csvSep, dec: LOCALES.en.dec })), bs = inLang('bs', () => toCSV([e], t, { sep: LOCALES.bs.csvSep, dec: LOCALES.bs.dec }));
      ok(def.includes(';12.3;'), 'podrazumijevano');
      ok(en.split('\r\n')[0].startsWith('﻿Date,Time,Color,'), 'en zaglavlje ' + en.slice(0, 60));
      ok(en.includes(',12.3,') && en.includes('Brown') && en.includes('Good'), 'en red ' + en.split('\r\n')[1]);
      ok(bs.includes(';"12,3";') || bs.includes(';12,3;'), 'bs red ' + bs.split('\r\n')[1]);
      ok(bs.split('\r\n')[0].startsWith('﻿Datum;Vrijeme;Boja;'), 'bs zaglavlje');
    } },
    { name: 'Izvještaj na engleskom: bez bosanskog teksta, ručni opis i bol prevedeni, engleski datumi', fn: () => {
      const es = [
        sanitizeEntry({ id: 'a', ts: 1, date: '2026-12-01', time: '09:00', color: { source: 'opis', cats: ['crna'] }, bristol: 4, ext: { pain: 3 }, answers: { e_bleed: 'ne' }, level: 2, kind: 'x' }),
        sanitizeEntry({ id: 'b', ts: 2, date: '2026-12-02', time: '10:30', color: { source: 'foto', grade: 'ogranicen', coverage: 'djelimicna', cats: ['smeda'] }, bristol: 6, ext: { mucus: 'da' }, level: null, kind: 'foto_bez_zakljucka' })
      ];
      const txt = inLang('en', () => blocksToText(reportBlocks(buildReport(es, '2026-11-28', '2026-12-04'), new Date(2026, 11, 4, 12, 0))));
      ok(!/[čćđšžČĆĐŠŽ]/.test(txt), 'bosanska slova: ' + (txt.match(/.{0,30}[čćđšžČĆĐŠŽ].{0,30}/) || [''])[0]);
      ok(txt.includes('manual description') && txt.includes('pain 3/10'), 'ručni opis / bol');
      ok(txt.includes('28 Nov 2026') && txt.includes('4 Dec 2026, 12:00'), 'datumi');
      ok(txt.includes('DOCTOR SOON') && txt.includes('Limited'), 'nivo i kvalitet');
      const bs = inLang('bs', () => blocksToText(reportBlocks(buildReport(es, '2026-11-28', '2026-12-04'), new Date(2026, 11, 4, 12, 0))));
      ok(bs.includes('ručni opis') && bs.includes('bol 3/10') && bs.includes('28. 11. 2026.'), 'bs izvještaj nepromijenjen');
    } },
  ] },
  { name: 'Istovremene izmjene iz dva taba (2.1.0)', kind: 'podaci', tests: [
    { name: 'entryFingerprint: isti zapis daje isti otisak i poslije ponovnog sanitizeEntry (idempotentno)', fn: () => {
      const raws = [
        { id: 'a', ts: 1765800000000, date: '2026-12-15', time: '12:00', color: { source: 'foto', grade: 'dobar', coverage: 'dovoljna', confirmed: 3, cats: ['smeda', 'crvena'], geo: { photoPct: 3.21, overlapPct: 1, objectPct: 55.5 }, regions: [{ cat: 'smeda', grade: 'dobar', hex: '#754625', lab: { L: 34.6, a: 17.1, b: 28.2 }, stool: 'da' }] }, bristol: 5, answers: { e_bleed: 'ne', c_redfood: 'nesig' }, ext: { pain: 3, notes: 'x', mucus: 'da' }, level: 2, kind: 'x', history: [{ at: 1, from: { level: 0, kind: 'a', rules: '2.0.0' }, to: { level: 2, kind: 'x', rules: '2.0.3' }, why: 'izmjena' }], edited: true },
        { id: 'b', ts: 1, color: { source: 'nema', cats: [] }, answers: {}, ext: {}, level: null, kind: 'nema' },
        { schema: SCHEMA, id: 'c', ts: 5, date: '2026-01-01', time: '00:00', source: 'bez-fotografije', color: { source: 'opis', cats: ['crna'] }, level: 3 }
      ];
      for (const r of raws) { const a = sanitizeEntry(r), b = sanitizeEntry(JSON.parse(JSON.stringify(a))); ok(entryFingerprint(a) === entryFingerprint(b), 'nije idempotentno: ' + r.id); ok(entryFingerprint(a) === entryFingerprint(r), 'sirovi i sanitizovani: ' + r.id); }
      ok(entryFingerprint(null) === null, 'null');
      const a = sanitizeEntry(raws[0]); ok(entryFingerprint(a) !== entryFingerprint({ ...a, bristol: 6 }), 'promjena mora promijeniti otisak');
    } },
    { name: 'putIf (MemStore): upis kad je zapis nepromijenjen; sukob kad ga je drugi tab izmijenio ili obrisao', fn: async () => {
      const s = new MemStore(), e0 = sanitizeEntry({ id: 'z', ts: 1, date: '2026-12-01', time: '09:00', color: { source: 'nema', cats: [] }, bristol: 4, ext: {}, answers: {}, level: 0, kind: 'k' });
      ok((await s.putIf(e0, null)).ok, 'prvi upis');
      ok((await s.putIf(e0, null)).reason === 'exists', 'drugi "prvi" upis mora biti odbijen');
      const seenA = entryFingerprint(e0), seenB = entryFingerprint(e0);
      const fromA = sanitizeEntry({ ...e0, bristol: 2 }), fromB = sanitizeEntry({ ...e0, ext: { notes: 'B' } });
      ok((await s.putIf(fromA, seenA)).ok, 'tab A upisuje');
      const rb = await s.putIf(fromB, seenB);
      ok(!rb.ok && rb.reason === 'changed', 'tab B mora dobiti sukob: ' + JSON.stringify(rb));
      ok((await s.getEntry('z')).bristol === 2, 'izmjena taba A je sačuvana');
      await s.del('z');
      const rd = await s.putIf(fromB, entryFingerprint(fromA));
      ok(!rd.ok && rd.reason === 'deleted' && !(await s.getEntry('z')), 'obrisani zapis se ne vraća');
    } },
    { name: 'Ponovno čuvanje istog taba (mergeResave) i dalje prolazi uslovni upis', fn: async () => {
      const s = new MemStore(), e1 = sanitizeEntry({ id: 'r', ts: 1, date: '2026-12-01', time: '09:00', color: { source: 'nema', cats: [] }, bristol: 4, ext: {}, answers: {}, level: 0, kind: 'k' });
      ok((await s.putIf(e1, null)).ok, 'prvo čuvanje');
      const e2 = mergeResave(await s.getEntry('r'), sanitizeEntry({ ...e1, bristol: 5 }));
      ok((await s.putIf(e2, entryFingerprint(e1))).ok, 'ponovno čuvanje');
      ok((await s.getEntry('r')).bristol === 5, 'bristol 5');
    } },
  ] },
];
