// Testovi dodati u 2.0.5 (ispravke grešaka). Rade u Node-u i u Razvojnom režimu preglednika.
// Regresioni testovi u pregledniku (IndexedDB, K-means u interfejsu) su u QA paketu: testovi/regresija-2.0.5.mjs.
// Tehnička provjera koda; nije klinička validacija.
import { polygonIsSimple, sampledPositions, coverageGeometry } from './geometry.js';
import { regionPixels } from './image.js';
import { scrubEntryFromMeta, mergeResave, sanitizeEntry, migrateEntries, RULES_VERSION } from './data.js';
import { MemStore } from './store.js';

const ok = (c, msg) => { if (!c) throw new Error(msg); };
const P = a => a.map(([x, y]) => ({ x, y }));
const E = (id, extra = {}) => sanitizeEntry({ schema: 3, id, ts: 1765800000000, source: 'provjera', color: { source: 'nema', cats: [] }, answers: {}, ext: {}, level: null, kind: 'nema_boje', ...extra });

const polyCases = [
  ['kvadrat', [[0, 0], [10, 0], [10, 10], [0, 10]], true],
  ['kvadrat u smjeru kazaljke', [[0, 0], [0, 10], [10, 10], [10, 0]], true],
  ['kolinearni uzastopni vrhovi u istom smjeru', [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]], true],
  ['uzastopno ponovljena tačka', [[0, 0], [0, 0], [10, 0], [10, 10], [0, 10]], true],
  ['zadnja tačka = prva', [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], true],
  ['konkavni (L) poligon', [[0, 0], [20, 0], [20, 5], [5, 5], [5, 20], [0, 20]], true],
  ['leptir (pravi presjek)', [[0, 0], [10, 10], [10, 0], [0, 10]], false],
  ['ponovljen nesusjedni vrh', [[0, 0], [10, 0], [5, 5], [10, 10], [0, 10], [5, 5]], false],
  ['T-dodir vrha i nesusjedne ivice', [[0, 0], [10, 0], [10, 10], [5, 0], [0, 10]], false],
  ['kolinearno preklapanje nesusjednih ivica', [[0, 0], [10, 0], [10, 10], [4, 10], [6, 0], [2, 0]], false],
  ['dodir dva nesusjedna vrha (bez presjeka ivica)', [[0, 0], [4, 0], [4, 4], [8, 4], [8, 8], [4, 8], [4, 4], [0, 4]], false],
  ['šiljak unazad (susjedne ivice se preklapaju)', [[0, 0], [10, 0], [10, 10], [10, 5], [0, 10]], false],
  ['sve tačke na pravoj', [[0, 0], [5, 0], [10, 0]], false],
  ['dvije tačke', [[0, 0], [5, 5]], false],
  ['tri iste tačke', [[3, 3], [3, 3], [3, 3]], false],
  ['prazno / null', null, false],
];

export const suites205 = [
  { name: 'polygonIsSimple: rubni slučajevi (2.0.5)', kind: 'algoritam', tests: polyCases.map(([name, pts, want]) => ({
    name: `${name} → ${want ? 'jednostavan' : 'nije jednostavan'}`, fn: () => { const got = polygonIsSimple(pts && P(pts)); ok(got === want, `dobijeno ${got}`); } })) },

  { name: 'Geometrijski obuhvat vs. uzorkovani pikseli (2.0.5)', kind: 'algoritam', tests: [
    { name: 'sampledPositions daje isti broj piksela kao regionPixels (mjerenje boje) za 200 krugova, i uz ivice slike', fn: () => {
      const W = 640, H = 480, img = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
      let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let k = 0; k < 200; k++) {
        const c = { x: rnd() * W, y: rnd() * H, r: 2 + rnd() * 300 };
        const a = sampledPositions([c], W, H).sum, b = regionPixels(img, c).length;
        ok(a === b, `krug ${JSON.stringify(c)}: ${a} ≠ ${b}`);
      }
    } },
    { name: 'Veliki krug (r = 150): uzorkovano je oko ¼ geometrijskog obuhvata (mreža sa korakom 2)', fn: () => {
      const c = { x: 320, y: 240, r: 150 }, g = coverageGeometry([c], 640, 480), sp = sampledPositions([c], 640, 480);
      const ratio = sp.unique / g.unionPx;
      ok(ratio > 0.2 && ratio < 0.3, `omjer ${ratio}`);
    } },
    { name: 'Mali krug (r = 30): uzorkuje se svaki piksel; razlika od geometrije je samo rub (model centra piksela)', fn: () => {
      const c = { x: 100.5, y: 100.5, r: 30 }, g = coverageGeometry([c], 640, 480), sp = sampledPositions([c], 640, 480);
      ok(Math.abs(sp.unique - g.unionPx) <= 2 * Math.PI * 30 * 0.25 + 8, `${sp.unique} vs ${g.unionPx}`);
    } },
    { name: 'Dva preklopljena kruga: zbir po područjima > broj različitih uzorkovanih piksela', fn: () => {
      const sp = sampledPositions([{ x: 200, y: 200, r: 40 }, { x: 230, y: 200, r: 40 }], 640, 480);
      ok(sp.sum > sp.unique && sp.perRegion.length === 2, JSON.stringify(sp));
    } },
  ] },

  { name: 'Brisanje iz internih kopija (2.0.5)', kind: 'podaci', tests: [
    { name: 'scrubEntryFromMeta uklanja zapis iz rezervne kopije i dnevnika migracije, ostale ne dira', fn: () => {
      const bk = { at: 1, app: '2.0.4', rules: '2.0.3', entries: [{ id: 'a', ext: { notes: 'x' } }, { id: 'b' }] };
      const r = scrubEntryFromMeta('backup-before-rules-2.0.3', bk, 'a');
      ok(r && r.removed === 1 && !r.drop && r.v.entries.length === 1 && r.v.entries[0].id === 'b', JSON.stringify(r));
      ok(bk.entries.length === 2, 'ulaz ne smije biti izmijenjen');
      const r2 = scrubEntryFromMeta('backup-before-rules-2.0.3', { entries: [{ id: 'a' }] }, 'a');
      ok(r2.drop === true, 'prazna kopija se briše cijela');
      const log = [{ at: 1, log: [{ id: 'a', from: {}, to: {} }, { id: 'b' }] }, { at: 2, log: [] }];
      const r3 = scrubEntryFromMeta('migrations', log, 'a');
      ok(r3 && r3.removed === 1 && r3.v[0].log.length === 1 && r3.v[0].log[0].id === 'b', JSON.stringify(r3));
      ok(scrubEntryFromMeta('settings', { diary: true }, 'a') === null, 'podešavanja se ne diraju');
      ok(scrubEntryFromMeta('backup-before-rules-2.0.3', bk, 'nema') === null, 'nepostojeći id');
    } },
    { name: 'MemStore.del briše zapis i njegove kopije u meta', fn: async () => {
      const s = new MemStore();
      await s.put(E('a')); await s.put(E('b'));
      await s.setMeta('backup-before-rules-' + RULES_VERSION, { entries: [{ id: 'a' }, { id: 'b' }] });
      await s.setMeta('migrations', [{ at: 1, log: [{ id: 'a' }] }]);
      const r = await s.del('a');
      const bk = await s.getMeta('backup-before-rules-' + RULES_VERSION), lg = await s.getMeta('migrations');
      ok(r.copies === 2 && bk.entries.length === 1 && bk.entries[0].id === 'b' && lg[0].log.length === 0, JSON.stringify({ r, bk, lg }));
      ok((await s.all()).map(e => e.id).join() === 'b', 'ostaje samo b');
    } },
  ] },

  { name: 'Ponovno čuvanje zapisa (2.0.5)', kind: 'podaci', tests: [
    { name: 'mergeResave zadržava orig, history, created i edited; dodaje stavku izmjene kad se preporuka promijeni', fn: () => {
      const prev = E('x', { level: 3, kind: 'boja', edited: true, created: { app: '2.0.4', rules: '2.0.3' }, algo: { app: '2.0.4', rules: '2.0.3' },
        orig: { level: 0, kind: 'uobicajeno_foto', algo: { app: null, rules: null, guess: '2.0.0-2.0.1' }, schema: 2, at: 5 },
        history: [{ at: 9, from: { level: 0, kind: 'uobicajeno_foto', rules: null }, to: { level: null, kind: 'nepotpuna_pokrivenost', rules: '2.0.3' }, why: 'migracija' }] });
      const next = E('x', { level: null, kind: 'foto_bez_zakljucka', algo: { app: '2.0.5', rules: '2.0.3' }, created: { app: '2.0.5', rules: '2.0.3' } });
      const m = mergeResave(prev, next, 100);
      ok(m.orig && m.orig.level === 0 && m.orig.kind === 'uobicajeno_foto', 'orig');
      ok(m.history.length === 2 && m.history[1].why === 'izmjena' && m.history[1].from.level === 3 && m.history[1].to.kind === 'foto_bez_zakljucka', JSON.stringify(m.history));
      ok(m.created.app === '2.0.4' && m.edited === true && m.algo.app === '2.0.5' && m.level === null, JSON.stringify({ c: m.created, e: m.edited, a: m.algo }));
    } },
    { name: 'mergeResave bez promjene preporuke ne dodaje stavku; bez prethodnog zapisa vraća novi', fn: () => {
      const prev = E('y', { level: 1, kind: 'k', history: [] }), next = E('y', { level: 1, kind: 'k' });
      ok(mergeResave(prev, next).history.length === 0, 'bez nove stavke');
      ok(mergeResave(null, next) === next, 'bez prethodnog');
    } },
    { name: 'mergeResave čuva najviše 20 stavki istorije', fn: () => {
      const h = Array.from({ length: 20 }, (_, i) => ({ at: i, from: { level: 1, kind: 'a', rules: '2.0.3' }, to: { level: 2, kind: 'b', rules: '2.0.3' }, why: 'izmjena' }));
      const m = mergeResave(E('z', { level: 2, kind: 'b', history: h }), E('z', { level: 1, kind: 'a' }), 999);
      ok(m.history.length === 20 && m.history[19].at === 999 && m.history[0].at === 1, `${m.history.length} ${m.history[0].at}`);
    } },
    { name: 'Migracija poslije ponovnog čuvanja ostaje idempotentna (zapis je već po aktuelnim pravilima)', fn: () => {
      const m = mergeResave(E('w', { level: 1, kind: 'a', algo: { app: '2.0.5', rules: RULES_VERSION } }), E('w', { level: 1, kind: 'a', algo: { app: '2.0.5', rules: RULES_VERSION } }));
      const r = migrateEntries([m]);
      ok(r.count.current === 1 && r.write.length === 0, JSON.stringify(r.count));
    } },
  ] },
];
