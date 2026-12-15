// Tehnički (opisni) statistički pokazatelji boje u području (2.0.4). Čiste funkcije, bez DOM-a.
// NE utiču na kategoriju boje, kvalitet mjerenja ni preporuku. Referentni klasifikator ostaje classify() u color.js.

import { lab, classify, clamp, deltaE2000 } from './color.js';

export const PCTS = [5, 25, 50, 75, 95];

// Percentil sa linearnom interpolacijom između susjednih vrijednosti sortiranog niza (Hyndman–Fan tip 7).
export function percentile(sorted, p) {
  const n = sorted.length;
  if (!n) return null;
  if (n === 1) return sorted[0];
  const h = (n - 1) * p / 100, lo = Math.floor(h), hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}
export function describe(values) {
  const s = Float64Array.from(values).sort();
  const out = {}; for (const p of PCTS) out['p' + p] = percentile(s, p);
  out.iqr = out.p75 - out.p25;
  return out;
}
const medianOf = values => percentile(Float64Array.from(values).sort(), 50);

// Nijansa u CIELAB-u: h_ab = atan2(b*, a*) u stepenima [0, 360). Za C*ab < CHROMA_MIN nijansa nije definisana (akromatsko).
export const CHROMA_MIN = 6, HUE_BIN = 30;
export const hueAngle = L => { const h = Math.atan2(L.b, L.a) * 180 / Math.PI; return h < 0 ? h + 360 : h; };

// Ulaz: korigovani RGB pikseli područja [[r,g,b], ...] (bez odsjaja). Izlaz: opisna statistika.
export function regionColorStats(rgbPixels, opts = {}) {
  const n = rgbPixels.length;
  if (!n) return null;
  const labs = rgbPixels.map(p => lab(p[0], p[1], p[2]));
  const rgb = [0, 1, 2].map(c => describe(rgbPixels.map(p => p[c])));
  const L = ['L', 'a', 'b'].map(k => describe(labs.map(q => q[k])));
  // Medijana po kanalu (to nije nužno boja nekog stvarnog piksela).
  const medLab = { L: L[0].p50, a: L[1].p50, b: L[2].p50 };
  // Robusna disperzija: rastojanje CIEDE2000 svakog piksela od medijane (uzorak do 600 piksela, deterministički korak).
  const step = Math.max(1, Math.floor(n / (opts.deSample || 600)));
  const de = [];
  for (let i = 0; i < n; i += step) de.push(deltaE2000(labs[i], medLab));
  const deS = Float64Array.from(de).sort();
  // MAD po kanalu u CIELAB-u (skaliran sa 1,4826, procjena σ za normalnu raspodjelu).
  const mad = ['L', 'a', 'b'].map((k, i) => { const m = [L[0].p50, L[1].p50, L[2].p50][i]; return 1.4826 * medianOf(labs.map(q => Math.abs(q[k] - m))); });
  // Histogram nijansi (12 korpi po 30°) + akromatski pikseli.
  const bins = new Array(360 / HUE_BIN).fill(0); let achrom = 0;
  for (const q of labs) { const C = Math.hypot(q.a, q.b); if (C < CHROMA_MIN) { achrom++; continue; } bins[Math.min(bins.length - 1, Math.floor(hueAngle(q) / HUE_BIN))]++; }
  const ranked = bins.map((v, i) => ({ from: i * HUE_BIN, to: (i + 1) * HUE_BIN, share: v / n })).filter(b => b.share > 0).sort((a, b) => b.share - a.share || a.from - b.from);
  return {
    n, rgb, lab: L, medianRGB: rgb.map(d => d.p50), medianLab: medLab,
    dispersion: { deMedian: percentile(deS, 50), deP95: percentile(deS, 95), madLab: mad, sampled: de.length },
    hue: { binDeg: HUE_BIN, chromaMin: CHROMA_MIN, bins: bins.map(v => v / n), achromatic: achrom / n, dominant: ranked[0] || null, secondary: ranked[1] || null }
  };
}

// Nesigurnost kategorije bez izmišljenih vjerovatnoća: koliki dio piksela je u glavnoj kategoriji i koliki dio
// (uzorak do 1500 piksela) mijenja kategoriju pri pomaku ±3 po RGB kanalu (26 susjeda). To su udjeli piksela, ne vjerovatnoće.
export function categoryStability(rgbPixels, mainCat, delta = 3) {
  const n = rgbPixels.length;
  if (!n) return null;
  let same = 0;
  for (const p of rgbPixels) if (classify(p[0], p[1], p[2]) === mainCat) same++;
  const step = Math.max(1, Math.floor(n / 1500));
  let checked = 0, unstable = 0;
  for (let i = 0; i < n; i += step) {
    const p = rgbPixels[i], k0 = classify(p[0], p[1], p[2]); checked++;
    let ch = false;
    for (const dr of [-delta, 0, delta]) { for (const dg of [-delta, 0, delta]) { for (const db of [-delta, 0, delta]) {
      if (!dr && !dg && !db) continue;
      if (classify(clamp(p[0] + dr, 0, 255), clamp(p[1] + dg, 0, 255), clamp(p[2] + db, 0, 255)) !== k0) { ch = true; break; }
    } if (ch) break; } if (ch) break; }
    if (ch) unstable++;
  }
  return { mainShare: same / n, unstableShare: unstable / checked, checked };
}

// ---------- EKSPERIMENTALNO: K-means u CIELAB-u ----------
// Samo opis dominantnih nijansi. Ne koristi se za kategorije, kvalitet ni preporuke.
// Deterministička inicijalizacija: prvi centar je piksel najbliži medijani po kanalu; svaki sljedeći je piksel
// najudaljeniji od već izabranih centara (maximin). Jednake udaljenosti rješava manji indeks. Lloyd iteracije.
export function kmeansLab(points, k = 3, { maxIter = 50, tol = 1e-4 } = {}) {
  const n = points.length;
  if (!n) return null;
  k = Math.max(1, Math.min(k, n));
  const d2 = (p, q) => (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;
  const med = { L: medianOf(points.map(p => p.L)), a: medianOf(points.map(p => p.a)), b: medianOf(points.map(p => p.b)) };
  let first = 0; for (let i = 1; i < n; i++) if (d2(points[i], med) < d2(points[first], med)) first = i;
  const centers = [{ ...points[first] }];
  const minD = points.map(p => d2(p, centers[0]));
  while (centers.length < k) {
    let best = -1; for (let i = 0; i < n; i++) if (best < 0 || minD[i] > minD[best]) best = i;
    if (minD[best] <= 0) break; // manje različitih boja nego k
    centers.push({ ...points[best] });
    for (let i = 0; i < n; i++) minD[i] = Math.min(minD[i], d2(points[i], centers[centers.length - 1]));
  }
  const K = centers.length, assign = new Int32Array(n);
  let iter = 0, converged = false, inertia = 0;
  for (; iter < maxIter; iter++) {
    inertia = 0;
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = d2(points[i], centers[0]);
      for (let j = 1; j < K; j++) { const dd = d2(points[i], centers[j]); if (dd < bd) { bd = dd; bj = j; } }
      assign[i] = bj; inertia += bd;
    }
    const sum = Array.from({ length: K }, () => ({ L: 0, a: 0, b: 0, n: 0 }));
    for (let i = 0; i < n; i++) { const s = sum[assign[i]]; s.L += points[i].L; s.a += points[i].a; s.b += points[i].b; s.n++; }
    let shift = 0;
    for (let j = 0; j < K; j++) {
      if (!sum[j].n) continue; // prazan klaster zadržava prethodni centar
      const c = { L: sum[j].L / sum[j].n, a: sum[j].a / sum[j].n, b: sum[j].b / sum[j].n };
      shift = Math.max(shift, Math.sqrt(d2(c, centers[j]))); centers[j] = c;
    }
    if (shift < tol) { converged = true; iter++; break; }
  }
  const counts = new Array(K).fill(0); for (let i = 0; i < n; i++) counts[assign[i]]++;
  const clusters = centers.map((c, j) => ({ lab: c, share: counts[j] / n, n: counts[j] })).sort((p, q) => q.share - p.share || p.lab.L - q.lab.L);
  const pairs = [];
  for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) pairs.push({ i, j, de00: deltaE2000(clusters[i].lab, clusters[j].lab) });
  return { k: K, n, iterations: iter, converged, inertia: inertia / n, clusters, pairs };
}
