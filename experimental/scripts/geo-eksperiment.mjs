// Geometrija: tačnost rasterskog brojanja u odnosu na tačnu (analitičku) površinu unije krugova i vrijeme
// izvršavanja u zavisnosti od veličine slike i broja krugova. Upotreba: node geo-eksperiment.mjs <app> <out>
import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
const [APP, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const G = await import(pathToFileURL(path.join(APP, 'js/geometry.js')).href);
let s = 20260416; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const rows = [];
for (let i = 0; i < 1000; i++) {
  const W = 1600, H = 1200, n = 1 + Math.floor(rnd() * 12), rmax = 20 + rnd() * 120;
  // krugovi potpuno unutar slike, da analitička unija bude uporediva (ivice se testiraju posebno)
  const cs = Array.from({ length: n }, () => { const r = 5 + rnd() * rmax; return { x: r + rnd() * (W - 2 * r), y: r + rnd() * (H - 2 * r), r }; });
  const t0 = performance.now(); const g = G.coverageGeometry(cs, W, H); const ms = performance.now() - t0;
  const t1 = performance.now(); const exact = G.unionAreaExact(cs); const msE = performance.now() - t1;
  const per = cs.reduce((a, c) => a + 2 * Math.PI * c.r, 0);
  rows.push({ i, n, unija_raster: g.unionPx, unija_analiticki: +exact.toFixed(3), razlika: +(g.unionPx - exact).toFixed(3), rel_pct: +(100 * (g.unionPx - exact) / exact).toFixed(4), razlika_po_obimu: +((g.unionPx - exact) / per).toFixed(5), ms_raster: +ms.toFixed(3), ms_analiticki: +msE.toFixed(3) });
}
const q = (a, p) => { const x = Float64Array.from(a).sort(); return +x[Math.min(x.length - 1, Math.floor(p * (x.length - 1)))].toFixed(4); };
const timing = [];
for (const [W, H] of [[800, 600], [1600, 1200], [4000, 3000]]) for (const n of [1, 3, 10, 30]) {
  const cs = Array.from({ length: n }, (_, k) => ({ x: W * (0.2 + 0.6 * ((k * 0.618) % 1)), y: H * (0.2 + 0.6 * ((k * 0.381) % 1)), r: Math.min(W, H) * 0.06 }));
  const poly = [{ x: W * 0.1, y: H * 0.1 }, { x: W * 0.9, y: H * 0.15 }, { x: W * 0.8, y: H * 0.9 }, { x: W * 0.2, y: H * 0.85 }];
  for (let w = 0; w < 3; w++) G.coverageGeometry(cs, W, H, poly);
  const reps = 20, t0 = performance.now(); for (let r = 0; r < reps; r++) G.coverageGeometry(cs, W, H, poly); const ms = (performance.now() - t0) / reps;
  const t1 = performance.now(); for (let r = 0; r < reps; r++) G.unionMask(cs, W, H); const msM = (performance.now() - t1) / reps;
  timing.push({ W, H, krugova: n, ms_geometrija_sa_poligonom: +ms.toFixed(3), ms_maska: +msM.toFixed(3), maska_MB: +(W * H / 1048576).toFixed(2) });
}
const S = { napomena: 'Raster: piksel pripada krugu ako je njegov centar unutar kruga. Analitički: Greenova teorema po lukovima granice unije.',
  konfiguracija: rows.length, rel_greska_pct: { medijan: q(rows.map(r => Math.abs(r.rel_pct)), 0.5), p95: q(rows.map(r => Math.abs(r.rel_pct)), 0.95), max: q(rows.map(r => Math.abs(r.rel_pct)), 1) },
  apsolutna_greska_po_obimu: { medijan: q(rows.map(r => Math.abs(r.razlika_po_obimu)), 0.5), p95: q(rows.map(r => Math.abs(r.razlika_po_obimu)), 0.95), max: q(rows.map(r => Math.abs(r.razlika_po_obimu)), 1) },
  vrijeme: timing, node: process.version };
fs.writeFileSync(path.join(OUT, 'geometrija-sazetak.json'), JSON.stringify(S, null, 1));
fs.writeFileSync(path.join(OUT, 'geometrija-raster-vs-analiticki.csv'), [Object.keys(rows[0]).join(','), ...rows.map(r => Object.values(r).join(','))].join('\n'));
console.log(JSON.stringify(S, null, 0));
