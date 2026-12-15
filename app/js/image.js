// Obrada fotografije: kvalitet, balans bijele, mjerenje označenih područja, eksperimentalna segmentacija.
// Slika je objekat { width, height, data: Uint8ClampedArray RGBA }. Bez DOM-a.

import { clamp, toLin, fromLin, hsv, lab, luma, classify, classifyRobust, CATS, isSus, deltaE2000 } from './color.js';
import { regionColorStats, categoryStability, kmeansLab } from './colorstats.js';
import { unionMask } from './geometry.js';

const median = arr => { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[s.length >> 1]; };
const mean = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

// ---------- Globalni kvalitet fotografije ----------
export function globalQuality(img) {
  const { width: W, height: H, data: d } = img;
  const step = Math.max(1, Math.round(Math.sqrt((W * H) / 120000)));
  let n = 0, sumL = 0, dark = 0, clip = 0;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const i = (y * W + x) * 4, L = luma(d[i], d[i + 1], d[i + 2]);
    n++; sumL += L; if (L < 25) dark++;
    if (d[i] >= 250 && d[i + 1] >= 250 && d[i + 2] >= 250) clip++;
  }
  // Zamućenost: varijansa Laplaciana na umanjenoj sivoj slici (najviše 400 px).
  const sc = Math.min(1, 400 / Math.max(W, H)), w = Math.max(3, Math.round(W * sc)), h = Math.max(3, Math.round(H * sc));
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(W - 1, Math.round(x / sc)), sy = Math.min(H - 1, Math.round(y / sc)), i = (sy * W + sx) * 4;
    g[y * w + x] = luma(d[i], d[i + 1], d[i + 2]);
  }
  let ls = 0, ls2 = 0, ln = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x, v = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w];
    ls += v; ls2 += v * v; ln++;
  }
  const blurVar = ln ? ls2 / ln - (ls / ln) ** 2 : 0;
  // Neujednačeno osvjetljenje: 90. percentil svjetline po kvadrantima.
  const q = [[], [], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) q[(y < h / 2 ? 0 : 2) + (x < w / 2 ? 0 : 1)].push(g[y * w + x]);
  const p90 = q.map(a => { const s = Float32Array.from(a).sort(); return s[Math.floor(s.length * 0.9)] || 0; });
  const unevenRatio = Math.max(...p90) ? Math.min(...p90) / Math.max(...p90) : 0;
  return { meanL: sumL / n, darkFrac: dark / n, clipFrac: clip / n, blurVar, unevenRatio };
}

// ---------- Balans bijele ----------
// Automatski: najsvjetliji neodsjajni, gotovo neutralni pikseli (bijela šolja, papir).
// Ako ih nema dovoljno, sivi svijet (prosjek malo zasićenih piksela). Računa se jednom po fotografiji.
export function autoWhite(img) {
  const { width: W, height: H, data: d } = img;
  const step = Math.max(1, Math.round(Math.sqrt((W * H) / 80000)));
  const px = [];
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const i = (y * W + x) * 4;
    if (d[i] >= 250 && d[i + 1] >= 250 && d[i + 2] >= 250) continue; // odsjaj, nema informacije o boji svjetla
    px.push([d[i], d[i + 1], d[i + 2], luma(d[i], d[i + 1], d[i + 2])]);
  }
  if (!px.length) return { ref: [235, 235, 235], method: 'nema', neutral: false };
  px.sort((a, b) => b[3] - a[3]);
  const top = px.slice(0, Math.max(20, Math.floor(px.length * 0.05)));
  const neu = top.filter(p => hsv(p[0], p[1], p[2]).s < 0.3);
  if (neu.length >= top.length * 0.3) {
    return { ref: [0, 1, 2].map(c => mean(neu.map(p => p[c]))), method: 'bijela', neutral: true };
  }
  const grey = px.filter(p => hsv(p[0], p[1], p[2]).s < 0.3 && p[3] > 40);
  if (grey.length > px.length * 0.1) {
    return { ref: [0, 1, 2].map(c => mean(grey.map(p => p[c]))), method: 'sivi-svijet', neutral: false };
  }
  return { ref: [0, 1, 2].map(c => mean(top.map(p => p[c]))), method: 'najsvjetlije', neutral: false };
}

// Referenca koju je korisnik označio (bijela ili neutralno siva površina).
export function referenceFromRegion(img, region) {
  const px = regionPixels(img, region);
  const ref = [0, 1, 2].map(c => median(px.map(p => p[c])));
  if (!px.length) return { ref: [235, 235, 235], valid: false, problems: ['ref_small'] };
  const { s } = hsv(...ref), L = luma(...ref);
  const clipFrac = px.filter(p => p[0] >= 250 && p[1] >= 250 && p[2] >= 250).length / Math.max(1, px.length);
  const problems = [];
  if (px.length < 20) problems.push('ref_small');
  // Bijela površina pod toplim ili hladnim svjetlom smije biti obojena (to i ispravljamo),
  // ali ne smije biti jako zasićena niti imati nijansu koju svjetlo ne daje (zelena, ljubičasta, crvena).
  const h = hsv(...ref).h;
  const illum = (h >= 18 && h <= 65) || (h >= 180 && h <= 250);
  if (s > 0.5 || (s > 0.12 && !illum)) problems.push('ref_colored');
  if (L < 40) problems.push('ref_dark');
  if (clipFrac > 0.5) problems.push('ref_clipped');
  return { ref, valid: !problems.length || (problems.length === 1 && problems[0] === 'ref_clipped'), problems };
}

// Von Kries dijagonalna korekcija u linearnom RGB-u. Bijela -> 235, neutralno siva (18 %) -> 119.
export function makeWB(ref, kind = 'bijela') {
  const target = toLin(kind === 'siva' ? 119 : 235);
  const lin = ref.map(v => Math.max(toLin(Math.max(v, 1)), 1e-4));
  const gains = lin.map(v => clamp(target / v, 0.3, 4));
  const cast = Math.max(...lin) / Math.min(...lin);
  return { gains, cast, ref, kind };
}
export const correct = (rgb, wb) => [0, 1, 2].map(c => fromLin(toLin(rgb[c]) * wb.gains[c]));

// ---------- Pikseli područja ----------
export function regionPixels(img, { x, y, r }) {
  const { width: W, height: H, data: d } = img, out = [];
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(H - 1, Math.ceil(y + r));
  const step = Math.max(1, Math.floor(r / 60)); // najviše oko 11 000 piksela po krugu
  for (let yy = y0; yy <= y1; yy += step) for (let xx = x0; xx <= x1; xx += step) {
    const dx = xx - x, dy = yy - y;
    if (dx * dx + dy * dy > r * r) continue;
    const i = (yy * W + xx) * 4;
    out.push([d[i], d[i + 1], d[i + 2], dx, dy]);
  }
  return out;
}

// ---------- Mjerenje jednog područja ----------
export const MINOR_SHARE = 0.06;

// Šum (2.0.2). Inženjerske granice podešene na sintetičkim slikama (Gaussov šum po kanalu),
// NISU provjerene na stvarnim fotografijama. Fina tekstura stolice može povećati procjenu.
export const NOISE_LIMITED = 8, NOISE_BAD = 22;
export function estimateNoise(valid, region) {
  const step = Math.max(1, Math.floor(region.r / 60));
  const at = new Map();
  for (const q of valid) at.set(q.o[3] + ',' + q.o[4], q);
  const diffs = [[], [], []];
  for (const q of valid) {
    const n = at.get((q.o[3] + step) + ',' + q.o[4]);
    if (!n) continue;
    for (let c = 0; c < 3; c++) diffs[c].push(n.c[c] - q.c[c]);
  }
  if (diffs[0].length < 20) return { sigma: 0, perChannel: [0, 0, 0], pairs: diffs[0].length };
  const perChannel = diffs.map(d => { const m = median(d); return 1.4826 * median(d.map(v => Math.abs(v - m))) / Math.SQRT2; });
  return { sigma: Math.max(...perChannel), perChannel, pairs: diffs[0].length };
}

export function measureRegion(img, region, wb) {
  const all = regionPixels(img, region);
  const reasons = [];
  if (!all.length) return { ok: false, grade: 'nedovoljan', reasons: ['r_outside'] };
  const clipped = all.filter(p => p[0] >= 250 && p[1] >= 250 && p[2] >= 250).length;
  const corrected = all.map(p => {
    const c = correct([p[0], p[1], p[2]], wb), hv = hsv(...c);
    return { o: p, c, hv, glare: (hv.v > 0.93 && hv.s < 0.15) || (p[0] >= 250 && p[1] >= 250 && p[2] >= 250) };
  });
  const valid = corrected.filter(q => !q.glare);
  const n = all.length, glareFrac = (n - valid.length) / n, clipFrac = clipped / n;
  const res = { ok: true, n, valid: valid.length, glareFrac, clipFrac, minors: [], reasons };
  if (valid.length < 30) { res.ok = false; res.grade = 'nedovoljan'; reasons.push(glareFrac > 0.5 ? 'r_glare_all' : 'r_few'); return res; }

  const origMed = [0, 1, 2].map(c => median(valid.map(q => q.o[c])));
  const corrMed = [0, 1, 2].map(c => median(valid.map(q => q.c[c])));
  res.orig = origMed; res.corr = corrMed; res.lab = lab(...corrMed); res.hsv = hsv(...corrMed);
  // Procjena digitalnog šuma (2.0.2): razlike susjednih piksela po kanalu, robusno (MAD).
  res.noise = estimateNoise(valid, region);
  // Eksperimentalno (CIEDE2000, samo opis): pomak boje zbog balansa bijele i raspon nijansi u krugu.
  res.deWB = deltaE2000(lab(...origMed), res.lab);
  const stepS = Math.max(1, Math.floor(valid.length / 400));
  const spread = [];
  for (let i = 0; i < valid.length; i += stepS) spread.push(deltaE2000(lab(...valid[i].c), res.lab));
  res.deSpread = median(spread);

  // Unutrašnja raspodjela kategorija: dominantna boja ne smije sakriti manje važne nijanse.
  const hist = {};
  for (const q of valid) { const k = q.k = classify(...q.c); hist[k] = (hist[k] || 0) + 1; }
  const shares = Object.entries(hist).map(([k, v]) => [k, v / valid.length]).sort((a, b) => b[1] - a[1]);
  res.hist = Object.fromEntries(shares);
  const [major, majorShare] = shares[0];
  for (const q of valid) q.k = q.k || classify(...q.c);
  const majorPx = valid.filter(q => q.k === major);
  const majorMed = [0, 1, 2].map(c => median(majorPx.map(q => q.c[c])));
  const robust = classifyRobust(majorMed);
  // 2.0.4: opisna statistika i stabilnost kategorije (ne mijenjaju kategoriju ni kvalitet).
  const cPx = valid.map(q => q.c);
  res.stats = regionColorStats(cPx);
  res.stability = categoryStability(cPx, major);

  let cat = major, candidates = [major], borderline = false;
  if (majorShare < 0.5) {
    cat = 'neodredjena'; candidates = shares.filter(s => s[1] >= 0.2).map(s => s[0]);
    reasons.push('r_mixed');
  } else if (robust.borderline) {
    borderline = true;
    const susCand = robust.candidates.filter(isSus);
    if (!isSus(major) && susCand.length) { cat = 'neodredjena'; candidates = robust.candidates; reasons.push('r_border_sus'); }
    else { candidates = robust.candidates; reasons.push('r_border'); }
  }
  // Značajne primjese mogućih krvi (npr. crvena mrlja na smeđoj stolici).
  for (const [k, sh] of shares) {
    if (k !== cat && isSus(k) && sh >= MINOR_SHARE && hist[k] >= 15) res.minors.push({ cat: k, share: sh });
  }
  // Liči li na pozadinu (bijela šolja, papir) ili vodu?
  const L = res.lab, chroma = Math.hypot(L.a, L.b);
  if (L.L > 82 && chroma < 10) { res.background = true; reasons.push('r_background'); }
  if (cat === 'plava') reasons.push('r_blue');

  // Kvalitet područja
  const lum = valid.map(q => luma(...q.c)), m = mean(lum);
  const sd = Math.sqrt(mean(lum.map(v => (v - m) ** 2)));
  const quad = [0, 1, 2, 3].map(k => mean(valid.filter(q => (q.o[3] >= 0 ? 1 : 0) + (q.o[4] >= 0 ? 2 : 0) === k).map(q => luma(...q.c))));
  const qv = quad.filter(v => v > 0);
  const shadowRatio = qv.length ? Math.max(...qv) / Math.max(1, Math.min(...qv)) : 1;
  const origL = luma(...origMed);
  res.sd = sd; res.shadowRatio = shadowRatio;

  let grade = 'dobar';
  const down = g => { if (g === 'nedovoljan' || (g === 'ogranicen' && grade === 'dobar')) grade = g; };
  if (res.background) down('nedovoljan');
  if (origL < 10) { down('nedovoljan'); reasons.push('r_too_dark'); }
  if (glareFrac > 0.15) { down('ogranicen'); reasons.push('r_glare'); }
  if (clipFrac > 0.05 && !reasons.includes('r_glare')) { down('ogranicen'); reasons.push('r_clip'); }
  if (shadowRatio > 2) { down('ogranicen'); reasons.push('r_shadow'); }
  else if (sd > 40) { down('ogranicen'); reasons.push('r_uneven'); }
  if (valid.length < 150) { down('ogranicen'); reasons.push('r_small'); }
  if (res.noise.sigma >= NOISE_BAD) { down('nedovoljan'); reasons.push('r_noise_high'); }
  else if (res.noise.sigma >= NOISE_LIMITED) { down('ogranicen'); reasons.push('r_noise'); }
  if (cat === 'plava') down('nedovoljan');
  res.grade = grade;
  res.cat = cat; res.candidates = candidates; res.borderline = borderline;
  if (grade === 'nedovoljan') res.ok = false;
  return res;
}

// ---------- Cjelokupna analiza ----------
// gq: globalQuality, auto: autoWhite (oboje se računaju jednom po fotografiji).
export function analyze(img, { regions = [], reference = null, gq, auto }) {
  gq = gq || globalQuality(img);
  auto = auto || autoWhite(img);
  const notes = [];
  let wb, wbSource = 'auto', refCheck = null;
  if (reference) {
    refCheck = referenceFromRegion(img, reference);
    if (refCheck.valid) { wb = makeWB(refCheck.ref, reference.kind); wbSource = 'rucno'; }
    else notes.push('g_ref_invalid');
  }
  if (!wb) {
    wb = makeWB(auto.ref, 'bijela');
    if (!auto.neutral) notes.push('g_no_white');
  }
  const refL = luma(...wb.ref);
  let grade = 'dobar';
  const down = g => { if (g === 'nedovoljan' || (g === 'ogranicen' && grade === 'dobar')) grade = g; };
  if (gq.meanL < 35 || (wbSource === 'auto' && refL < 60)) { down('nedovoljan'); notes.push('g_dark'); }
  else if (gq.meanL < 60) { down('ogranicen'); notes.push('g_dim'); }
  if (gq.clipFrac > 0.35) { down('nedovoljan'); notes.push('g_over'); }
  else if (gq.clipFrac > 0.12) { down('ogranicen'); notes.push('g_over_some'); }
  if (gq.blurVar < 2) { down('nedovoljan'); notes.push('g_blur'); }
  else if (gq.blurVar < 15) { down('ogranicen'); notes.push('g_blur_some'); }
  if (gq.unevenRatio < 0.5) { down('ogranicen'); notes.push('g_uneven'); }
  if (wbSource === 'auto' && !auto.neutral) down('ogranicen');
  if (refCheck && !refCheck.valid) down('ogranicen');
  if (wb.cast > 1.8) notes.push('g_cast');

  const measured = regions.map((r, i) => ({ id: r.id ?? i + 1, region: r, stool: STOOL.includes(r.stool) ? r.stool : null, ...measureRegion(img, r, wb) }));
  const summary = summarize(measured, grade);
  // photoGrade: samo fotografija (svjetlo, oštrina, balans bijele); grade: zajedno sa uključenim područjima.
  return { global: gq, auto, wb: { gains: wb.gains, cast: wb.cast, ref: wb.ref, kind: wb.kind, source: wbSource }, refCheck, notes, photoGrade: grade, grade: summary.grade, regions: measured, summary };
}

// ---------- Pokrivenost fotografije (2.0.2) ----------
// Korisnik za svako područje odgovara „Je li ovo stolica?“: da / ne / nesig (ne znam).
// Područje označeno sa „ne“ ne ulazi u opis boje ni u kvalitet. Pokrivenost je tehnička mjera
// uzorkovanja, odvojena od kvaliteta mjerenja i od zdravstvenih informacija.
// COVERAGE_MIN je tehnička preporuka iz sintetičkog testa E9 (više područja otkriva više mrlja),
// NIJE medicinski prag i nije klinički validirana.
export const STOOL = ['da', 'ne', 'nesig'];
export const COVERAGE_MIN = 3;

// Zbirni opis više područja. photoGrade je kvalitet same fotografije (iz analyze).
export function summarize(measured, photoGrade = 'dobar') {
  const included = measured.filter(m => m.stool !== 'ne');
  const excluded = measured.filter(m => m.stool === 'ne');
  const usable = included.filter(m => m.ok);
  let grade = photoGrade || 'dobar';
  const down = g => { if (g === 'nedovoljan' || (g === 'ogranicen' && grade === 'dobar')) grade = g; };
  if (!usable.length) grade = 'nedovoljan';
  for (const m of usable) down(m.grade);
  const cats = new Map();
  const add = (k, src) => { if (!cats.has(k)) cats.set(k, []); cats.get(k).push(src); };
  for (const m of usable) {
    add(m.cat, { region: m.id, kind: 'glavna' });
    if (m.cat === 'neodredjena') for (const c of m.candidates) if (c !== 'neodredjena') add(c, { region: m.id, kind: 'kandidat' });
    for (const mi of m.minors) add(mi.cat, { region: m.id, kind: 'primjesa', share: mi.share });
  }
  const list = [...cats.keys()].sort((a, b) => CATS[b].sev - CATS[a].sev);
  const mains = new Set(usable.map(m => m.cat));
  const confirmed = usable.filter(m => m.stool === 'da').length;
  const coverage = !usable.length ? 'nema' : confirmed >= COVERAGE_MIN ? 'dovoljna' : 'djelimicna';
  const susRegion = m => m.ok && (isSus(m.cat) || m.minors.length > 0 || (m.cat === 'neodredjena' && m.candidates.some(isSus)));
  let maxDE = null;
  const dePairs = [];
  for (let i = 0; i < usable.length; i++) for (let j = i + 1; j < usable.length; j++) {
    const d = deltaE2000(usable[i].lab, usable[j].lab); if (maxDE == null || d > maxDE) maxDE = d;
    dePairs.push({ a: usable[i].id, b: usable[j].id, de00: d });
  }
  return {
    usable: usable.length, total: measured.length,
    cats: list, mainCats: [...mains],
    sus: list.some(isSus),
    conflict: mains.size > 1,
    onlyBrown: usable.length > 0 && list.length === 1 && list[0] === 'smeda',
    grade, photoGrade: photoGrade || 'dobar',
    worst: list[0] || null,
    coverage, confirmed, unconfirmed: usable.length - confirmed, excluded: excluded.length,
    excludedSus: excluded.filter(susRegion).map(m => m.id),
    maxDE, dePairs
  };
}

// ---------- Eksperimentalna automatska segmentacija ----------
export function segment(img, wb) {
  const { width: W, height: H, data: d } = img;
  const sc = Math.min(1, 180 / Math.max(W, H)), w = Math.max(4, Math.round(W * sc)), h = Math.max(4, Math.round(H * sc));
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(W - 1, Math.round(x / sc)), sy = Math.min(H - 1, Math.round(y / sc)), i = (sy * W + sx) * 4;
    const c = correct([d[i], d[i + 1], d[i + 2]], wb), q = hsv(...c);
    const bg = (q.s < 0.2 && q.v > 0.5) || (q.h >= 170 && q.h < 260 && q.v > 0.35) || q.v > 0.92;
    mask[y * w + x] = !bg && (q.s > 0.2 || q.v < 0.35) ? 1 : 0;
  }
  // Najveća povezana komponenta koja ne dodiruje mnogo ivicu slike.
  const lab = new Int32Array(w * h).fill(-1);
  let best = null;
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s] >= 0) continue;
    const stack = [s], px = []; let edge = 0; lab[s] = s;
    while (stack.length) {
      const k = stack.pop(); px.push(k);
      const x = k % w, y = (k / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge++;
      for (const n of [k - 1, k + 1, k - w, k + w]) {
        if (n < 0 || n >= w * h) continue;
        if ((n === k - 1 && x === 0) || (n === k + 1 && x === w - 1)) continue;
        if (mask[n] && lab[n] < 0) { lab[n] = s; stack.push(n); }
      }
    }
    if (edge > px.length * 0.05) continue;
    if (!best || px.length > best.length) best = px;
  }
  if (!best || best.length < w * h * 0.004 || best.length > w * h * 0.6) return { ok: false };
  const pts = best.map(k => [k % w, (k / w) | 0]);
  const cx = mean(pts.map(p => p[0])), cy = mean(pts.map(p => p[1]));
  const near = (tx, ty) => pts.reduce((b, p) => ((p[0] - tx) ** 2 + (p[1] - ty) ** 2 < (b[0] - tx) ** 2 + (b[1] - ty) ** 2 ? p : b), pts[0]);
  const far = (tx, ty) => pts.reduce((b, p) => ((p[0] - tx) ** 2 + (p[1] - ty) ** 2 > (b[0] - tx) ** 2 + (b[1] - ty) ** 2 ? p : b), pts[0]);
  const c = near(cx, cy), a = far(c[0], c[1]), b = far(a[0], a[1]);
  const inward = (p) => near(p[0] + (c[0] - p[0]) * 0.3, p[1] + (c[1] - p[1]) * 0.3);
  const out = [c, inward(a), inward(b)].map(p => ({ x: p[0] / sc, y: p[1] / sc }));
  const uniq = out.filter((p, i) => out.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 10 / sc) === i);
  return { ok: true, points: uniq, areaFrac: best.length / (w * h) };
}

// ---------- EKSPERIMENTALNO (2.0.4): K-means u CIELAB-u nad jedinstvenim pikselima uključenih područja ----------
// Pikseli iz preklopljenih krugova broje se jednom (maska unije). Uzorak je deterministički (svaki n-ti piksel).
// Rezultat je samo opis nijansi; ne ulazi u kategorije, kvalitet ni preporuke.
export function clusterRegions(img, regions, wb, k = 3, maxPoints = 6000) {
  const { width: W, height: H, data: d } = img;
  const inc = (regions || []).filter(r => r && r.stool !== 'ne' && r.r > 0);
  if (!inc.length) return null;
  const mask = unionMask(inc, W, H);
  let total = 0; for (let i = 0; i < mask.length; i++) total += mask[i];
  const step = Math.max(1, Math.ceil(total / maxPoints));
  const pts = []; let seen = 0, glare = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    if (seen++ % step) continue;
    const j = i * 4, c = correct([d[j], d[j + 1], d[j + 2]], wb), hv = hsv(...c);
    if ((hv.v > 0.93 && hv.s < 0.15) || (d[j] >= 250 && d[j + 1] >= 250 && d[j + 2] >= 250)) { glare++; continue; }
    pts.push(lab(...c));
  }
  const res = kmeansLab(pts, k);
  if (!res) return null;
  for (const cl of res.clusters) cl.nearestCat = classifyLab(cl.lab);
  return { ...res, uniquePx: total, step, glareSkipped: glare };
}
// Lab -> sRGB (D65), samo za opis centra klastera.
function labToRgb(L) {
  const fy = (L.L + 16) / 116, fx = fy + L.a / 500, fz = fy - L.b / 200;
  const inv = t => t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787;
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, g = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z, b = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
  return [r, g, b].map(fromLin);
}
function classifyLab(L) { const rgb = labToRgb(L); return { rgb, cat: classify(...rgb) }; }
