// Eksperiment: K-means (k=3, CIELAB, deterministička inicijalizacija) na scenama E9 (iste tačke i seed kao
// colorimetry2.mjs) i na odvojenom skupu za generalizaciju. Pitanja: (1) da li je rezultat deterministički,
// (2) da li se pojavi grupa čija je najbliža kategorija "sumnjiva" kada mrlja postoji / ne postoji,
// (3) vrijeme izvršavanja. K-means je OPISNI eksperimentalni modul i ne koristi se za zaključke.
// Upotreba: node km-eksperiment.mjs <folder_aplikacije> <izlazni_folder>
import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
import { render, geometry, rng, gauss } from '../../test-data/generator/scene.mjs';
const [APP, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const C = await import(pathToFileURL(path.join(APP, 'js/color.js')).href), I = await import(pathToFileURL(path.join(APP, 'js/image.js')).href);
const rows = []; let determinismFail = 0, kmMs = 0, anMs = 0, kmRuns = 0;
function scene(set, meta, o, pts) {
  const { img, g } = render(o);
  const regions = pts.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: g.regionR, stool: 'da' }));
  let t = performance.now(); const a = I.analyze(img, { regions }); anMs += performance.now() - t;
  t = performance.now(); const k1 = I.clusterRegions(img, regions, a.wb, 3); kmMs += performance.now() - t; kmRuns++;
  const k2 = I.clusterRegions(img, regions, a.wb, 3);
  if (JSON.stringify(k1) !== JSON.stringify(k2)) determinismFail++;
  // Stvarni udio mrlje unutar unije krugova (iz geometrije scene; "blob" model iz scene.mjs).
  let inU = 0, inP = 0;
  if (o.patch && o.patchShare > 0) {
    const W = g.W; const seen = new Set();
    for (const rg of regions) for (let y = rg.y - rg.r; y <= rg.y + rg.r; y++) for (let x = rg.x - rg.r; x <= rg.x + rg.r; x++) {
      if ((x - rg.x) ** 2 + (y - rg.y) ** 2 > rg.r * rg.r) continue; const k = y * W + x; if (seen.has(k) || !g.stool[k]) continue; seen.add(k); inU++;
      const dx = (x - g.patchPoint.x) / (g.r * 1.2), dy = (y - g.patchPoint.y) / (g.r * 0.8); if (dx * dx + dy * dy <= o.patchShare * 4) inP++;
    }
  }
  const susCl = k1 ? k1.clusters.filter(c => C.isSus(c.nearestCat.cat)) : [];
  rows.push({ set, ...meta, mrlja_u_krugovima_pct: inU ? +(100 * inP / inU).toFixed(1) : 0, produkcija_sumnjiva: a.summary.sus ? 1 : 0,
    kmeans_sumnjiva_grupa: susCl.length ? 1 : 0, kmeans_udio_sumnjive_pct: +(100 * susCl.reduce((s, c) => s + c.share, 0)).toFixed(1),
    kmeans_grupe: k1 ? k1.clusters.map(c => `${c.nearestCat.cat}:${(100 * c.share).toFixed(0)}`).join(' ') : '', iteracije: k1 ? k1.iterations : '' });
}
// E9 (identične tačke i seed kao u colorimetry2.mjs: rng(909), udio × broj tačaka × 25 ponavljanja)
{ const g = geometry(); const r = rng(909);
  for (const share of [0, 0.05, 0.1, 0.2, 0.35]) for (const k of [1, 2, 3, 5]) for (let rep = 0; rep < 25; rep++) {
    const pts = Array.from({ length: k }, () => { const p = g.line[(r() * g.line.length) | 0]; return { x: Math.round(p[0] + gauss(r) * 4), y: Math.round(p[1] + gauss(r) * 4) }; });
    scene('E9', { mrlja: 'crvena', udio_mrlje: share, tacaka: k, rep }, { stool: [120, 72, 38], patch: [190, 30, 35], patchShare: share, patchMode: 'blob', seed: rep + 1 }, pts);
  } }
// Generalizacija: drugi seed, druge boje mrlje i stolice, drugi udjeli
{ const g = geometry(); const r = rng(4242);
  const BASES = [[120, 72, 38], [165, 115, 65], [70, 42, 24]], PATCH = [['tamnocrvena', [95, 18, 22]], ['crna', [28, 24, 22]], ['crvena', [170, 40, 40]]];
  for (const base of BASES) for (const [pn, pc] of PATCH) for (const share of [0, 0.08, 0.15, 0.3]) for (const k of [3, 5]) for (let rep = 0; rep < 6; rep++) {
    const pts = Array.from({ length: k }, () => { const p = g.line[(r() * g.line.length) | 0]; return { x: Math.round(p[0] + gauss(r) * 4), y: Math.round(p[1] + gauss(r) * 4) }; });
    scene('G', { mrlja: pn, osnova: base.join(' '), udio_mrlje: share, tacaka: k, rep }, { stool: base, patch: pc, patchShare: share, patchMode: 'blob', seed: 5000 + rep }, pts);
  } }
const grp = (set, keys) => { const m = new Map(); for (const r of rows.filter(r => r.set === set)) { const k = keys.map(x => r[x]).join('|'); const a = m.get(k) || { ...Object.fromEntries(keys.map(x => [x, r[x]])), n: 0, prod: 0, km: 0, mrlja_u_krugu: 0 }; a.n++; a.prod += r.produkcija_sumnjiva; a.km += r.kmeans_sumnjiva_grupa; a.mrlja_u_krugu += r.mrlja_u_krugovima_pct > 0 ? 1 : 0; m.set(k, a); }
  return [...m.values()].map(a => ({ ...a, produkcija_sumnjiva: `${a.prod}/${a.n}`, kmeans_sumnjiva_grupa: `${a.km}/${a.n}`, mrlja_bar_djelimicno_u_krugu: `${a.mrlja_u_krugu}/${a.n}`, prod: undefined, km: undefined })); };
const S = { napomena: 'Sintetičke scene. K-means je opisni eksperimentalni modul; ne utiče na kategorije, kvalitet ni preporuku. Nije klinička validacija.',
  scena: rows.length, nedeterministicnih: determinismFail, kmeans_ms_po_sceni: +(kmMs / kmRuns).toFixed(2), analyze_ms_po_sceni: +(anMs / kmRuns).toFixed(2),
  E9_po_udjelu: grp('E9', ['udio_mrlje']), E9_po_udjelu_tackama: grp('E9', ['udio_mrlje', 'tacaka']), G_po_mrlji_udjelu: grp('G', ['mrlja', 'udio_mrlje']),
  // Slučajevi gdje se razlikuju: K-means vidi sumnjivu grupu a produkcija ne, i obrnuto
  E9_neslaganja: { km_da_prod_ne: rows.filter(r => r.set === 'E9' && r.kmeans_sumnjiva_grupa && !r.produkcija_sumnjiva).length, km_ne_prod_da: rows.filter(r => r.set === 'E9' && !r.kmeans_sumnjiva_grupa && r.produkcija_sumnjiva).length },
  G_neslaganja: { km_da_prod_ne: rows.filter(r => r.set === 'G' && r.kmeans_sumnjiva_grupa && !r.produkcija_sumnjiva).length, km_ne_prod_da: rows.filter(r => r.set === 'G' && !r.kmeans_sumnjiva_grupa && r.produkcija_sumnjiva).length },
  memorija_MB: +(process.memoryUsage().rss / 1048576).toFixed(1) };
fs.writeFileSync(path.join(OUT, 'kmeans-sazetak.json'), JSON.stringify(S, null, 1));
const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
fs.writeFileSync(path.join(OUT, 'kmeans-scene.csv'), [cols.join(','), ...rows.map(r => cols.map(c => r[c] ?? '').join(','))].join('\n'));
console.log(JSON.stringify({ scena: S.scena, nedeterministicnih: S.nedeterministicnih, ms: S.kmeans_ms_po_sceni, E9: S.E9_po_udjelu, E9n: S.E9_neslaganja, Gn: S.G_neslaganja }, null, 0));
