// Sintetičke (nacrtane) scene za demonstraciju i automatske testove.
// Ovo NISU fotografije stvarne stolice: služe samo za provjeru tehničke ispravnosti algoritma.

export function makeImage(w, h, rgb = [141, 148, 156]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255; }
  return { width: w, height: h, data };
}

function blend(img, x, y, rgb, a = 1) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4, d = img.data;
  d[i] = d[i] * (1 - a) + rgb[0] * a; d[i + 1] = d[i + 1] * (1 - a) + rgb[1] * a; d[i + 2] = d[i + 2] * (1 - a) + rgb[2] * a;
}

export function ellipse(img, cx, cy, rx, ry, rgbFn, a = 1) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const t = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (t <= 1) blend(img, x, y, typeof rgbFn === 'function' ? rgbFn(t, x, y) : rgbFn, a);
  }
}

// Debela kriva (kobasica) duž tačaka, sa blagim sjenčenjem odozgo.
export function capsule(img, pts, r, rgb) {
  const minX = Math.min(...pts.map(p => p[0])) - r, maxX = Math.max(...pts.map(p => p[0])) + r;
  const minY = Math.min(...pts.map(p => p[1])) - r, maxY = Math.max(...pts.map(p => p[1])) + r;
  for (let y = Math.floor(minY); y <= maxY; y++) for (let x = Math.floor(minX); x <= maxX; x++) {
    let best = Infinity, off = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1], vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      const dx = x - (ax + t * vx), dy = y - (ay + t * vy), dd = Math.hypot(dx, dy);
      if (dd < best) { best = dd; off = dy; }
    }
    if (best <= r) { const shade = 1 + 0.12 * (-off / r); blend(img, x, y, rgb.map(v => v * shade)); }
  }
}

export function noise(img, amp = 7, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 2 * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
}

export function light(img, mult) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] *= mult[0]; d[i + 1] *= mult[1]; d[i + 2] *= mult[2]; }
}

export function boxBlur(img, rad = 3, passes = 2) {
  const { width: W, height: H } = img;
  for (let p = 0; p < passes; p++) for (const horiz of [true, false]) {
    const src = Uint8ClampedArray.from(img.data), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let k = -rad; k <= rad; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = (yy * W + xx) * 4; r += src[j]; g += src[j + 1]; b += src[j + 2]; n++;
      }
      const i = (y * W + x) * 4; d[i] = r / n; d[i + 1] = g / n; d[i + 2] = b / n;
    }
  }
}

// Scena: WC šolja odozgo, voda, stolica. Vraća sliku i korisne tačke.
export function scene(o = {}) {
  const W = o.w || 480, H = o.h || 340, img = makeImage(W, H, [141, 148, 156]);
  const cx = W / 2, cy = H / 2 + 5;
  ellipse(img, cx, cy, W * 0.46, H * 0.46, t => { const v = 251 - 34 * t; return [v, v + 1, v + 2]; });
  ellipse(img, cx, cy + H * 0.06, W * 0.28, H * 0.27, [205, 216, 220], 0.55);
  const pts = [[cx - W * 0.16, cy + H * 0.1], [cx - W * 0.05, cy - H * 0.02], [cx + W * 0.06, cy + H * 0.06], [cx + W * 0.16, cy - H * 0.04]];
  const r = Math.round(H * 0.075);
  capsule(img, pts, r, o.stool || [120, 72, 38]);
  const stoolPoint = { x: Math.round(cx - W * 0.05), y: Math.round(cy - H * 0.02) };
  let patchPoint = null;
  if (o.patch) {
    const pr = o.patchR || r * 0.55;
    patchPoint = { x: Math.round(cx + W * 0.06), y: Math.round(cy + H * 0.06) };
    ellipse(img, patchPoint.x, patchPoint.y, pr, pr * 0.6, o.patch);
  }
  if (o.glare) ellipse(img, stoolPoint.x + 4, stoolPoint.y - 3, r * 0.45, r * 0.3, [255, 255, 255]);
  if (o.shadow) {
    const d = img.data;
    for (let y = 0; y < H; y++) for (let x = Math.round(stoolPoint.x); x < W; x++) {
      const i = (y * W + x) * 4; d[i] *= 0.35; d[i + 1] *= 0.35; d[i + 2] *= 0.35;
    }
  }
  noise(img, o.noise ?? 7, o.seed || 7);
  if (o.light) light(img, o.light);
  if (o.exposure) light(img, [o.exposure, o.exposure, o.exposure]);
  if (o.blur) boxBlur(img, o.blur, 3);
  const whitePoint = { x: Math.round(cx - W * 0.34), y: Math.round(cy - H * 0.05) };
  const bgPoint = { x: Math.round(cx + W * 0.3), y: Math.round(cy - H * 0.25) };
  return { img, stoolPoint, patchPoint, whitePoint, bgPoint, r: Math.round(r * 0.6) };
}

// Probni uzorci za demonstraciju (nazivi su ključevi prevoda).
export const DEMOS = [
  { k: 'demo_brown', o: { stool: [120, 72, 38] }, bristol: 4 },
  { k: 'demo_darkbrown', o: { stool: [70, 42, 24] }, bristol: 3 },
  { k: 'demo_black', o: { stool: [28, 24, 22] }, bristol: 4 },
  { k: 'demo_maroon', o: { stool: [95, 18, 22] }, bristol: 5 },
  { k: 'demo_redpatch', o: { stool: [120, 72, 38], patch: [200, 22, 28] }, bristol: 3, two: true },
  { k: 'demo_clay', o: { stool: [205, 190, 160] }, bristol: 4 },
  { k: 'demo_yellow', o: { stool: [200, 160, 40] }, bristol: 6 },
  { k: 'demo_green', o: { stool: [70, 110, 40] }, bristol: 6 },
  { k: 'demo_warm', o: { stool: [120, 72, 38], light: [1, 0.86, 0.62] }, bristol: 4 },
  { k: 'demo_dark', o: { stool: [120, 72, 38], exposure: 0.22 }, bristol: 4 }
];
