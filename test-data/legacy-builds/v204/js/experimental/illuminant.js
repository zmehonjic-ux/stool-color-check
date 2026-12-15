// EKSPERIMENTALNO (2.0.4): alternativne metode korekcije osvjetljenja (balansa bijele).
// Ovaj modul aplikacija NE uvozi. Služi samo za poređenje na sintetičkim uzorcima (testovi/wb-eksperiment.mjs).
// Produkcijska logika ostaje u image.js (makeWB, referenceFromRegion, autoWhite) dok se rezultati ne pregledaju.
// Sve metode rade u linearnom sRGB-u (IEC 61966-2-1) i vraćaju 3×3 matricu M: rgbLin' = M · rgbLin.

export const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const fromLin = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Matrice (sRGB/D65; Hunt–Pointer–Estévez normalizovana na D65; Bradford).
export const RGB2XYZ = [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]];
export const XYZ2RGB = inv3(RGB2XYZ);
export const HPE = [[0.4002400, 0.7076000, -0.0808100], [-0.2263000, 1.1653200, 0.0457000], [0, 0, 0.9182200]];
export const BRADFORD = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]];
export const D65 = [0.95047, 1, 1.08883];
export const TARGET_WHITE = 235; // isto kao produkcija: bijela referenca -> 235 (8-bit)

export function mul3(A, B) { return A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])); }
export function mulv(A, v) { return A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); }
export function inv3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
}
const diag = v => [[v[0], 0, 0], [0, v[1], 0], [0, 0, v[2]]];

// Primjena matrice na 8-bitni RGB.
export const applyM = (M, rgb) => mulv(M, rgb.map(toLin)).map(fromLin);

// Kontrola: postojeći algoritam (dijagonalna von Kries korekcija direktno u linearnom sRGB-u), bez odbacivanja reference.
// gMax: gornja granica pojačanja (produkcija koristi 4). Veća granica se ispituje samo eksperimentalno.
export function diagonalRGB(refRGB, gMax = 4) {
  const t = toLin(TARGET_WHITE), lin = refRGB.map(v => Math.max(toLin(Math.max(v, 1)), 1e-4));
  return diag(lin.map(v => clamp(t / v, 0.3, gMax)));
}
// Hromatska adaptacija u prostoru konusa A (HPE = von Kries LMS; BRADFORD = Bradford):
// M = XYZ→RGB · A⁻¹ · diag(A·W_dst / A·W_src) · A · RGB→XYZ, gdje je W_src XYZ izmjerene reference,
// a W_dst bijela D65 sa Y koji odgovara 8-bitnoj vrijednosti 235.
export function coneAdaptation(refRGB, A) {
  const src = mulv(RGB2XYZ, refRGB.map(v => Math.max(toLin(Math.max(v, 1)), 1e-4)));
  const Y = toLin(TARGET_WHITE), dst = D65.map(v => v * Y);
  const s = mulv(A, src), d = mulv(A, dst);
  const D = diag([0, 1, 2].map(k => clamp(d[k] / s[k], 0.3, 4)));
  return mul3(XYZ2RGB, mul3(inv3(A), mul3(D, mul3(A, RGB2XYZ))));
}
export const vonKriesLMS = ref => coneAdaptation(ref, HPE);
export const bradford = ref => coneAdaptation(ref, BRADFORD);

// Pikseli slike bez odsjaja (bilo koji kanal >= 250 nosi nepotpunu informaciju o boji svjetla), sa korakom.
function sample(img, maxN = 80000) {
  const { width: W, height: H, data: d } = img, step = Math.max(1, Math.round(Math.sqrt((W * H) / maxN))), out = [];
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const i = (y * W + x) * 4; if (d[i] >= 250 || d[i + 1] >= 250 || d[i + 2] >= 250) continue;
    out.push([toLin(d[i]), toLin(d[i + 1]), toLin(d[i + 2])]);
  }
  return out;
}
// Gray World: prosjek scene je neutralan. Pojačanja čuvaju luminansu prosjeka: g_c = Ȳ / m_c.
export function grayWorld(img) {
  const px = sample(img); if (!px.length) return diag([1, 1, 1]);
  const m = [0, 1, 2].map(c => px.reduce((a, p) => a + p[c], 0) / px.length);
  const Y = 0.2126729 * m[0] + 0.7151522 * m[1] + 0.0721750 * m[2];
  return diag(m.map(v => clamp(Y / Math.max(v, 1e-4), 0.3, 4)));
}
// White Patch (Max-RGB, robusno): 99. percentil po kanalu (bez odsjaja) se preslikava u 235.
export function whitePatch(img, p = 0.99) {
  const px = sample(img); if (!px.length) return diag([1, 1, 1]);
  const t = toLin(TARGET_WHITE);
  const q = [0, 1, 2].map(c => { const s = Float64Array.from(px.map(v => v[c])).sort(); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; });
  return diag(q.map(v => clamp(t / Math.max(v, 1e-4), 0.3, 4)));
}

// Kandidat za G-08 (NIJE u produkciji): blaži prag zasićenosti reference za nijanse toplog svjetla.
// Produkcija odbacuje referencu kada je HSV zasićenost > 0,5, ili > 0,12 a nijansa nije u 18–65° ili 180–250°.
// Ovdje se za nijanse 18–65° dozvoljava zasićenost do sMax (podrazumijevano 0,75). Vraća { accept, warm }.
export function relaxedRefCheck(refRGB, sMax = 0.75) {
  const [r, g, b] = refRGB.map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const s = mx ? d / mx : 0;
  let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  const warm = h >= 18 && h <= 65, cool = h >= 180 && h <= 250;
  const L = 0.299 * refRGB[0] + 0.587 * refRGB[1] + 0.114 * refRGB[2];
  const accept = L >= 40 && (warm ? s <= sMax : s <= 0.5 && (s <= 0.12 || cool));
  return { accept, warm: warm && s > 0.5, s, h };
}

export const METHODS = {
  diagonal_rgb: { needsRef: true, fn: (img, ref) => diagonalRGB(ref) },
  von_kries_lms: { needsRef: true, fn: (img, ref) => vonKriesLMS(ref) },
  bradford: { needsRef: true, fn: (img, ref) => bradford(ref) },
  gray_world: { needsRef: false, fn: img => grayWorld(img) },
  white_patch: { needsRef: false, fn: img => whitePatch(img) }
};
