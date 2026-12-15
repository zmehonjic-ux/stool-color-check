// G-08 eksperiment (2.0.4): poređenje metoda korekcije osvjetljenja na sintetičkim scenama.
// Upotreba: node wb-eksperiment.mjs <folder_aplikacije_2.0.4> <izlazni_folder>
// Metode: postojeći algoritam (kontrola, produkcija sa ručnom referencom; i bez odbacivanja reference),
// von Kries (LMS, Hunt–Pointer–Estévez), Bradford, Gray World, White Patch, kandidat za G-08 (blaži prag),
// i bez korekcije. Metrike: ΔE00 izmjerene (korigovane) boje prema stvarnoj boji prototipa (medijan, srednja
// vrijednost, P95), slaganje kategorije classify() i propuštene "sumnjive" nijanse.
// Skupovi: A = isti prototipi, CCT i seed kao E3 u colorimetry2 (dijagonalni model svjetla);
//          B = odvojeni skup za generalizaciju (drugi seed, druge CCT, nasumične boje, dva modela svjetla);
//          C = pogrešna referenca (obojena površina umjesto bijele) — cijena blažeg praga.
// SINTETIČKI PODACI. Nije dokaz kliničke tačnosti niti ponašanja stvarne kamere.
import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
import { render, cctGains, rng, toLin, fromLin } from '../../test-data/generator/scene.mjs';
import { spectralMatrix, reflectanceMin } from './spectral.mjs';
import { de2000, labOf } from './de2000.mjs';
// Isti prototipi i CCT kao u colorimetry2.mjs (kopirano, da se ne pokreće njegov glavni program).
const PROTOS = [
  ['smeda_srednja', [120, 72, 38]], ['smeda_tamna', [70, 42, 24]], ['smeda_svijetla', [165, 115, 65]],
  ['narandzasto_smeda', [170, 95, 35]], ['crvenkasto_smeda', [140, 55, 35]], ['crna', [28, 24, 22]],
  ['tamnocrvena_bordo', [95, 18, 22]], ['crvena_svjeza', [190, 30, 35]], ['blijeda_glinasta', [205, 190, 160]],
  ['zuta', [200, 160, 40]], ['zelena', [70, 110, 40]], ['tamnozelena', [40, 60, 25]]
];
const CCTS = [2200, 2700, 3000, 3500, 4000, 5000, 6500, 7500, 9000];
const [APP, OUT, SHARD = '0/1'] = process.argv.slice(2);
// Podjela na procese: SHARD = 'i/n' (scena k se računa ako k % n === i); 'merge' spaja rezultate i pravi sažetak.
const MERGE = SHARD === 'merge'; const [SI, SN] = MERGE ? [0, 1] : SHARD.split('/').map(Number); let sceneNo = -1;
fs.mkdirSync(OUT, { recursive: true });
const imp = f => import(pathToFileURL(path.join(APP, f)).href);
const C = await imp('js/color.js'), I = await imp('js/image.js'), X = await import(new URL('../illuminant.js', import.meta.url).href); // 2.1.0: eksperimentalni kod je van aplikacije
const SUS = new Set(['crvena', 'tamnocrvena', 'crna']);
const isSus = c => C.isSus ? C.isSus(c) : SUS.has(c);
const med = px => [0, 1, 2].map(c => { const s = Float64Array.from(px.map(p => p[c])).sort(); return s[s.length >> 1]; });
const METHODS = ['bez_korekcije', 'kontrola_produkcija', 'kontrola_auto', 'kontrola_bez_odbacivanja', 'bez_odbacivanja_pojacanje_do_12', 'von_kries_lms', 'bradford', 'gray_world', 'white_patch', 'g08_kandidat'];
const timing = Object.fromEntries(METHODS.map(m => [m, 0]));
const rows = [];

function evalScene(set, meta, o, truthRGB, refPaint = null) {
  sceneNo++; if (MERGE || sceneNo % SN !== SI) return;
  const { img, g } = render(o);
  if (refPaint) { // obojena površina na mjestu bijele reference (pod istim svjetlom)
    const R = 14, lin = refPaint.map(toLin), M = o.mat, gn = o.gains || [1, 1, 1];
    const lit = M ? M.map(r => r[0] * lin[0] + r[1] * lin[1] + r[2] * lin[2]) : lin.map((v, c) => v * gn[c]);
    const col = lit.map(fromLin), r = rng(o.seed * 3 + 1);
    for (let y = g.whitePoint.y - R; y <= g.whitePoint.y + R; y++) for (let x = g.whitePoint.x - R; x <= g.whitePoint.x + R; x++) {
      const i = (y * g.W + x) * 4; for (let c = 0; c < 3; c++) img.data[i + c] = Math.max(0, Math.min(255, col[c] + (r() - 0.5) * 4));
    }
  }
  const region = { id: 1, x: g.stoolPoint.x, y: g.stoolPoint.y, r: g.regionR, stool: 'da' };
  const refReg = { x: g.whitePoint.x, y: g.whitePoint.y, r: 12, kind: 'bijela' };
  const raw = med(I.regionPixels(img, region));
  const refRGB = med(I.regionPixels(img, refReg));
  const truthLab = labOf(...truthRGB), truthCat = C.classify(...truthRGB);
  const res = {};
  const t = (m, fn) => { const t0 = performance.now(); const v = fn(); timing[m] += performance.now() - t0; res[m] = v; };
  t('bez_korekcije', () => ({ rgb: raw, accepted: null }));
  t('kontrola_produkcija', () => { const a = I.analyze(img, { regions: [region], reference: refReg }); const m = a.regions[0]; return { rgb: m && m.corr, appCat: m && m.ok ? m.cat : 'odbijeno', accepted: a.wb.source === 'rucno' }; });
  t('kontrola_auto', () => { const a = I.analyze(img, { regions: [region] }); const m = a.regions[0]; return { rgb: m && m.corr, appCat: m && m.ok ? m.cat : 'odbijeno', accepted: null }; });
  t('kontrola_bez_odbacivanja', () => ({ rgb: X.applyM(X.diagonalRGB(refRGB), raw), accepted: true }));
  t('bez_odbacivanja_pojacanje_do_12', () => ({ rgb: X.applyM(X.diagonalRGB(refRGB, 12), raw), accepted: true }));
  t('von_kries_lms', () => ({ rgb: X.applyM(X.vonKriesLMS(refRGB), raw), accepted: true }));
  t('bradford', () => ({ rgb: X.applyM(X.bradford(refRGB), raw), accepted: true }));
  t('gray_world', () => ({ rgb: X.applyM(X.grayWorld(img), raw), accepted: null }));
  t('white_patch', () => ({ rgb: X.applyM(X.whitePatch(img), raw), accepted: null }));
  t('g08_kandidat', () => { const ck = X.relaxedRefCheck(refRGB); if (ck.accept) return { rgb: X.applyM(X.diagonalRGB(refRGB), raw), accepted: true }; return { ...res.kontrola_auto, accepted: false }; });
  for (const m of METHODS) {
    const r = res[m]; if (!r.rgb) { rows.push({ set, ...meta, metoda: m, de00: '', kat: '', kat_stvarna: truthCat, slaganje: 0, sumnjiva_propustena: '', prihvacena_referenca: r.accepted ?? '' }); continue; }
    // Pošteno poređenje: kategorija za SVE metode = classify() korigovane boje (isti estimator).
    // Konačna kategorija aplikacije (može biti "neodredjena" na granici) bilježi se posebno za produkcijske metode.
    const cat = C.classify(...r.rgb.map(v => Math.round(v)));
    rows.push({ set, ...meta, metoda: m, de00: +de2000(truthLab, labOf(...r.rgb)).toFixed(3), kat: cat, kat_stvarna: truthCat, slaganje: cat === truthCat ? 1 : 0,
      sumnjiva_propustena: isSus(truthCat) ? (isSus(cat) ? 0 : 1) : '', lazno_sumnjiva: !isSus(truthCat) ? (isSus(cat) ? 1 : 0) : '', prihvacena_referenca: r.accepted ?? '', kat_aplikacije: r.appCat || '',
      ref_rgb: refRGB.map(v => Math.round(v)).join(' ') });
  }
}

const t0 = performance.now();
// ---- Skup A: kao E3 (isti prototipi, CCT, seed = sd*7919+T, 5 seedova), dijagonalni model ----
for (const [pn, pc] of PROTOS) for (const T of CCTS) for (let sd = 1; sd <= 5; sd++)
  evalScene('A', { model: 'dijagonalni', proto: pn, cct: T, seed: sd }, { stool: pc, gains: cctGains(T), seed: sd * 7919 + T }, pc);
// ---- Skup B: generalizacija. Druge CCT, drugi seed, 40 nasumičnih boja + prototipi, dva modela svjetla ----
const CCTS_B = [2400, 2900, 3200, 4500, 5500, 6000, 8000];
const rb = rng(20260415); const RAND = [];
while (RAND.length < 40) { const c = [20 + rb() * 200, 15 + rb() * 170, 10 + rb() * 140].map(Math.round); if (reflectanceMin(c.map(toLin)) >= 0) RAND.push(['nasumicna_' + (RAND.length + 1), c]); }
const SURF_B = [...PROTOS, ...RAND];
for (const model of ['dijagonalni', 'spektralni']) for (const [pn, pc] of SURF_B) for (const T of CCTS_B) for (let sd = 1; sd <= 3; sd++) {
  const o = { stool: pc, seed: 100003 + sd * 104729 + T, ...(model === 'spektralni' ? { mat: spectralMatrix(T) } : { gains: cctGains(T) }) };
  evalScene('B', { model, proto: pn, cct: T, seed: sd }, o, pc);
}
// ---- Skup C: pogrešna referenca (obojena površina), neutralno i toplo svjetlo ----
const WRONG = [['bez_plocica', [225, 205, 170]], ['svijetlo_zuta', [235, 225, 160]], ['breskva', [235, 200, 175]], ['svijetlo_roze', [235, 200, 210]], ['svijetlo_zelena', [200, 230, 190]], ['svijetlo_plava', [190, 210, 235]], ['karton', [200, 170, 130]]];
for (const [wn, wc] of WRONG) for (const T of [6500, 4000, 2700]) for (const [pn, pc] of PROTOS) for (let sd = 1; sd <= 2; sd++)
  evalScene('C', { model: 'dijagonalni', proto: pn, cct: T, seed: sd, pogresna_referenca: wn }, { stool: pc, gains: cctGains(T), seed: 700001 + sd * 31 + T }, pc, wc);
// ---- Skup D: obojena pozadina (pločice) oko šolje — provjera pretpostavke Gray World ----
const BGS = [['bez_plocice', [200, 170, 130]], ['plava_plocica', [90, 120, 170]], ['zelena_plocica', [100, 140, 90]], ['tamno_smeda', [90, 60, 40]]];
for (const [bn, bc] of BGS) for (const T of [6500, 3000]) for (const [pn, pc] of PROTOS) for (let sd = 1; sd <= 2; sd++)
  evalScene('D', { model: 'dijagonalni', proto: pn, cct: T, seed: sd, pozadina: bn }, { stool: pc, gains: cctGains(T), bg: bc, seed: 900001 + sd * 17 + T }, pc);
let totalMs = performance.now() - t0;
if (!MERGE) { fs.writeFileSync(path.join(OUT, `wb-shard-${SI}.json`), JSON.stringify({ rows, timing, totalMs, mem: process.memoryUsage() })); console.log('shard', SI, rows.length / METHODS.length, 'scena', Math.round(totalMs), 'ms'); process.exit(0); }
const memShards = [];
for (const f of fs.readdirSync(OUT).filter(f => /^wb-shard-\d+\.json$/.test(f)).sort()) { const d = JSON.parse(fs.readFileSync(path.join(OUT, f))); rows.push(...d.rows); for (const k in d.timing) timing[k] += d.timing[k]; totalMs = Math.max(totalMs, d.totalMs); memShards.push(+(d.mem.rss / 1048576).toFixed(1)); }
const key = r => [r.set, r.model, r.proto, r.cct, r.seed, r.pogresna_referenca || '', r.pozadina || '', r.metoda].join('|'); rows.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

// ---- Sažetak ----
const q = (a, p) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.min(s.length - 1, lo + 1); return +(s[lo] + (h - lo) * (s[hi] - s[lo])).toFixed(3); };
function summarize(filter, keys) {
  const groups = new Map();
  for (const r of rows) { if (!filter(r)) continue; const k = keys.map(x => r[x]).join('|'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  return [...groups.entries()].map(([k, rs]) => {
    const de = rs.filter(r => r.de00 !== '').map(r => r.de00), sus = rs.filter(r => r.sumnjiva_propustena !== ''), ns = rs.filter(r => r.lazno_sumnjiva !== '' && r.lazno_sumnjiva != null);
    const acc = rs.filter(r => r.prihvacena_referenca !== '');
    const o = Object.fromEntries(keys.map((x, i) => [x, k.split('|')[i]]));
    return { ...o, n: rs.length, n_de: de.length, de00_medijan: q(de, 0.5), de00_srednja: de.length ? +(de.reduce((a, b) => a + b, 0) / de.length).toFixed(3) : null, de00_p95: q(de, 0.95),
      slaganje_kategorije: `${rs.reduce((a, r) => a + r.slaganje, 0)}/${rs.length}`, slaganje_pct: +(100 * rs.reduce((a, r) => a + r.slaganje, 0) / rs.length).toFixed(1),
      sumnjiva_propustena: `${sus.reduce((a, r) => a + r.sumnjiva_propustena, 0)}/${sus.length}`, lazno_sumnjiva: `${ns.reduce((a, r) => a + r.lazno_sumnjiva, 0)}/${ns.length}`,
      referenca_prihvacena: acc.length ? `${acc.filter(r => r.prihvacena_referenca === true).length}/${acc.length}` : '' };
  });
}
const S = {
  napomena: 'Sintetički podaci (dijagonalni i spektralni model svjetla). Nije dokaz kliničke tačnosti niti ponašanja stvarne kamere. Dijagonalni model favorizuje dijagonalnu korekciju u RGB-u (kontrolu), jer je ona pod tim modelom tačna.',
  skupovi: { A: rows.filter(r => r.set === 'A').length / METHODS.length, B: rows.filter(r => r.set === 'B').length / METHODS.length, C: rows.filter(r => r.set === 'C').length / METHODS.length, D: rows.filter(r => r.set === 'D').length / METHODS.length },
  nasumicne_boje_B: RAND,
  A_po_metodi: summarize(r => r.set === 'A', ['metoda']),
  A_po_metodi_cct: summarize(r => r.set === 'A', ['metoda', 'cct']),
  B_po_modelu_metodi: summarize(r => r.set === 'B', ['model', 'metoda']),
  B_po_modelu_metodi_cct: summarize(r => r.set === 'B', ['model', 'metoda', 'cct']),
  C_po_metodi: summarize(r => r.set === 'C', ['metoda']),
  C_po_metodi_referenci: summarize(r => r.set === 'C', ['metoda', 'pogresna_referenca']),
  C_po_metodi_cct: summarize(r => r.set === 'C', ['metoda', 'cct']),
  D_po_metodi: summarize(r => r.set === 'D', ['metoda']),
  D_po_metodi_pozadini: summarize(r => r.set === 'D', ['metoda', 'pozadina']),
  vrijeme_ms_po_metodi_ukupno: Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, +v.toFixed(1)])),
  vrijeme_ms_po_sceni_po_metodi: Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, +(v / (rows.length / METHODS.length)).toFixed(3)])),
  ukupno_ms_najduzi_proces: +totalMs.toFixed(0), procesa: memShards.length, rss_MB_po_procesu: memShards, memorija_MB_spajanje: Object.fromEntries(Object.entries(process.memoryUsage()).map(([k, v]) => [k, +(v / 1048576).toFixed(1)])),
  node: process.version
};
fs.writeFileSync(path.join(OUT, 'wb-sazetak.json'), JSON.stringify(S, null, 1));
const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
fs.writeFileSync(path.join(OUT, 'wb-scene.csv'), [cols.join(','), ...rows.map(r => cols.map(c => r[c] ?? '').join(','))].join('\n'));
console.log('scene: A', S.skupovi.A, 'B', S.skupovi.B, 'C', S.skupovi.C, 'ms', S.ukupno_ms_najduzi_proces);
for (const x of S.A_po_metodi) console.log('A', x.metoda.padEnd(26), x.de00_medijan, x.de00_srednja, x.de00_p95, x.slaganje_pct, x.sumnjiva_propustena, x.referenca_prihvacena);
for (const x of S.B_po_modelu_metodi) console.log('B', x.model.padEnd(11), x.metoda.padEnd(26), x.de00_medijan, x.de00_srednja, x.de00_p95, x.slaganje_pct, x.sumnjiva_propustena, x.referenca_prihvacena);
for (const x of S.D_po_metodi) console.log('D', x.metoda.padEnd(26), x.de00_medijan, x.de00_srednja, x.de00_p95, x.slaganje_pct, x.sumnjiva_propustena, x.lazno_sumnjiva);
for (const x of S.C_po_metodi) console.log('C', x.metoda.padEnd(26), x.de00_medijan, x.de00_srednja, x.de00_p95, x.slaganje_pct, x.sumnjiva_propustena, x.lazno_sumnjiva, x.referenca_prihvacena);
