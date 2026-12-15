// Brzi, deterministički generator sintetičkih scena (WC šolja odozgo, voda, stolica).
// Nezavisan od app/js/synth.js: geometrija se računa jednom (maske), boje se primjenjuju po uzorku.
// OVO NISU fotografije stvarne stolice; služi samo za tehničko testiranje stabilnosti algoritma.

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function gauss(r) { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLin = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); };
export { toLin, fromLin };

// Geometrija (keš po veličini)
const cache = new Map();
export function geometry(W = 480, H = 340) {
  const key = W + 'x' + H; if (cache.has(key)) return cache.get(key);
  const cx = W / 2, cy = H / 2 + 5, N = W * H;
  const bowl = new Float32Array(N), water = new Float32Array(N), stool = new Float32Array(N), shade = new Float32Array(N).fill(1);
  const pts = [[cx - W * 0.16, cy + H * 0.1], [cx - W * 0.05, cy - H * 0.02], [cx + W * 0.06, cy + H * 0.06], [cx + W * 0.16, cy - H * 0.04]];
  const r = Math.round(H * 0.075);
  const bowlT = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x;
    const t = ((x - cx) / (W * 0.46)) ** 2 + ((y - cy) / (H * 0.46)) ** 2;
    if (t <= 1) { bowl[k] = 1; bowlT[k] = t; }
    const tw = ((x - cx) / (W * 0.28)) ** 2 + ((y - cy - H * 0.06) / (H * 0.27)) ** 2;
    if (tw <= 1) water[k] = 0.55;
    let best = Infinity, off = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], vx = bx - ax, vy = by - ay;
      const tt = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      const dx = x - (ax + tt * vx), dy = y - (ay + tt * vy), dd = Math.hypot(dx, dy);
      if (dd < best) { best = dd; off = dy; }
    }
    if (best <= r) { stool[k] = 1; shade[k] = 1 + 0.12 * (-off / r); }
  }
  // tačke na stolici (centralna linija) za višestruko uzorkovanje
  const line = [];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s <= 1; s += 0.05) line.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * s, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * s]);
  const g = { W, H, N, cx, cy, r, bowl, bowlT, water, stool, shade, pts, line,
    stoolPoint: { x: Math.round(cx - W * 0.05), y: Math.round(cy - H * 0.02) },
    patchPoint: { x: Math.round(cx + W * 0.06), y: Math.round(cy + H * 0.06) },
    whitePoint: { x: Math.round(cx - W * 0.34), y: Math.round(cy - H * 0.05) },
    regionR: Math.round(r * 0.6) };
  cache.set(key, g); return g;
}

// Planckov iluminant -> faktori u linearnom sRGB-u, normalizovani na 6500 K (aproksimacija).
export function cctGains(T) {
  const xyz = T => { // CIE daylight/Planck aproksimacija preko Kim et al. kubnog splajna
    let x;
    if (T <= 4000) x = -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 0.8776956e3 / T + 0.179910;
    else x = -3.0258469e9 / T ** 3 + 2.1070379e6 / T ** 2 + 0.2226347e3 / T + 0.240390;
    let y;
    if (T <= 2222) y = -1.1063814 * x ** 3 - 1.34811020 * x ** 2 + 2.18555832 * x - 0.20219683;
    else if (T <= 4000) y = -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867;
    else y = 3.0817580 * x ** 3 - 5.87338670 * x ** 2 + 3.75112997 * x - 0.37001483;
    const X = x / y, Y = 1, Z = (1 - x - y) / y;
    return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
  };
  const a = xyz(T), b = xyz(6504);
  const g = a.map((v, i) => v / b[i]);
  const m = g[1]; return g.map(v => v / m); // zeleni kanal = 1 (svjetlina ~ očuvana)
}

// Renderovanje. o: { stool:[r,g,b], patch:[r,g,b], patchShare (0..1 prostorna mješavina u stolici), patchMode:'speckle'|'blob',
//   gains:[r,g,b] (linearno, svjetlo), exposure, noise (sigma u 8-bit), seed, shadow (0..1 jačina, desna polovina stolice),
//   glare (poluprečnik odsjaja kao udio regiona), blur (rad) , w,h }
export function render(o = {}) {
  const g = geometry(o.w || 480, o.h || 340), { W, H, N } = g;
  const r = rng(o.seed || 1);
  const d = new Uint8ClampedArray(N * 4);
  const lin = new Float32Array(N * 3);
  const bg = (o.bg || [141, 148, 156]).map(toLin), wat = [205, 216, 220].map(toLin);
  const st = (o.stool || [120, 72, 38]), pa = o.patch || null;
  const share = o.patchShare ?? 0;
  for (let k = 0; k < N; k++) {
    let c;
    if (g.stool[k]) {
      let src = st;
      if (pa && share > 0) {
        if (o.patchMode === 'blob') { const x = k % W, y = (k / W) | 0; const dx = (x - g.patchPoint.x) / (g.r * 1.2), dy = (y - g.patchPoint.y) / (g.r * 0.8); if (dx * dx + dy * dy <= share * 4) src = pa; }
        else if (r() < share) src = pa;
      }
      c = src.map(v => fromLin(toLin(v)) * g.shade[k]); c = c.map(toLin);
    } else if (g.bowl[k]) {
      const v = 251 - 34 * g.bowlT[k]; let cc = [v, v + 1, v + 2].map(toLin);
      if (g.water[k]) cc = cc.map((x, i) => x * (1 - g.water[k]) + wat[i] * g.water[k]);
      c = cc;
    } else c = bg;
    lin[k * 3] = c[0]; lin[k * 3 + 1] = c[1]; lin[k * 3 + 2] = c[2];
  }
  // odsjaj
  if (o.glare) {
    const sp = g.stoolPoint, rr = g.regionR * o.glare;
    for (let y = Math.floor(sp.y - rr); y <= sp.y + rr; y++) for (let x = Math.floor(sp.x - rr); x <= sp.x + rr; x++) {
      if ((x - sp.x) ** 2 + (y - sp.y) ** 2 <= rr * rr) { const k = y * W + x; lin[k * 3] = lin[k * 3 + 1] = lin[k * 3 + 2] = 1.2; }
    }
  }
  // sjenka: desna polovina od tačke uzorkovanja
  if (o.shadow) for (let y = 0; y < H; y++) for (let x = g.stoolPoint.x; x < W; x++) { const k = (y * W + x) * 3; for (let c = 0; c < 3; c++) lin[k + c] *= (1 - o.shadow); }
  const gains = o.gains || [1, 1, 1], ex = o.exposure ?? 1;
  const ns = o.noise ?? 2;
  // 2.0.4: opcioni pun 3×3 model osvjetljenja (o.mat, linearni sRGB). Bez o.mat izlaz je identičan ranijem.
  if (o.mat) { const M = o.mat; for (let k = 0; k < N; k++) { const r0 = lin[k * 3], g0 = lin[k * 3 + 1], b0 = lin[k * 3 + 2]; for (let c = 0; c < 3; c++) lin[k * 3 + c] = Math.max(0, M[c][0] * r0 + M[c][1] * g0 + M[c][2] * b0); } }
  for (let k = 0; k < N; k++) for (let c = 0; c < 3; c++) {
    let v = fromLin(lin[k * 3 + c] * gains[c] * ex);
    if (ns) v += gauss(r) * ns;
    d[k * 4 + c] = v; d[k * 4 + 3] = 255;
  }
  const img = { width: W, height: H, data: d };
  if (o.blur) boxBlur(img, o.blur);
  return { img, g };
}

export function boxBlur(img, rad) {
  const { width: W, height: H } = img;
  for (let p = 0; p < 2; p++) for (const horiz of [true, false]) {
    const src = Uint8ClampedArray.from(img.data), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let a = 0, b = 0, cc = 0, n = 0;
      for (let k = -rad; k <= rad; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = (yy * W + xx) * 4; a += src[j]; b += src[j + 1]; cc += src[j + 2]; n++;
      }
      const i = (y * W + x) * 4; d[i] = a / n; d[i + 1] = b / n; d[i + 2] = cc / n;
    }
  }
}
