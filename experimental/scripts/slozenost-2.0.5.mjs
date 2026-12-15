// Mjerenje vremena za provjeru navedene složenosti (2.0.5). Najgori slučaj za unionAreaExact: svi krugovi se
// međusobno sijeku i nijedan nije unutar drugog (centri na maloj kružnici, isti poluprečnik).
// Upotreba: node slozenost-2.0.5.mjs <folder_aplikacije> <izlaz.json>
import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const [APP, OUT] = process.argv.slice(2);
const G = await import(pathToFileURL(path.join(APP, 'js/geometry.js')).href);
const time = (fn, minMs = 300) => { let reps = 0; const t0 = performance.now(); let t; do { fn(); reps++; t = performance.now() - t0; } while (t < minMs); return t / reps; };
const rows = [];
for (const n of [8, 16, 32, 64, 128, 256]) {
  const cs = Array.from({ length: n }, (_, i) => ({ x: 500 + 5 * Math.cos(2 * Math.PI * i / n), y: 500 + 5 * Math.sin(2 * Math.PI * i / n), r: 100 }));
  const ms = time(() => G.unionAreaExact(cs));
  const raster = time(() => G.coverageGeometry(cs, 1000, 1000));
  const m = n, poly = Array.from({ length: m }, (_, i) => ({ x: 500 + 300 * Math.cos(2 * Math.PI * i / m), y: 500 + 300 * Math.sin(2 * Math.PI * i / m) }));
  const simple = time(() => G.polygonIsSimple(poly));
  rows.push({ n, unionAreaExact_ms: ms, coverageGeometry_ms: raster, polygonIsSimple_ms: simple, simple: G.polygonIsSimple(poly) });
}
const slope = key => { const p = rows.slice(-3); const xs = p.map(r => Math.log(r.n)), ys = p.map(r => Math.log(r[key])); const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let a = 0, b = 0; for (let i = 0; i < xs.length; i++) { a += (xs[i] - mx) * (ys[i] - my); b += (xs[i] - mx) ** 2; } return a / b; };
const out = { rows, nagib_zadnje_3_tacke: { unionAreaExact: slope('unionAreaExact_ms'), coverageGeometry: slope('coverageGeometry_ms'), polygonIsSimple: slope('polygonIsSimple_ms') }, napomena: 'nagib log(vrijeme)/log(n): O(n^3) daje oko 3, O(n^2 log n) oko 2,1–2,3, O(n^2) oko 2' };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
