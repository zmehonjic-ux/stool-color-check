// Spektralni model osvjetljenja za provjeru generalizacije (2.0.4). SINTETIČKI MODEL, ne mjerenje kamere.
// CIE 1931 funkcije podudaranja boja: analitička aproksimacija Wyman, Sloan i Shirley (2013), višestruki lobovi.
// Izvor svjetla: Planckovo zračenje crnog tijela na temperaturi T. Refleksija površine: linearna kombinacija
// tri glatke bazne funkcije (Gaussovi pojasevi 450/540/610 nm). Pošto je baza trodimenzionalna, promjena
// svjetla je tačno linearna 3×3 transformacija u linearnom sRGB-u: M(T) = P·A_T·(P·A_ref)⁻¹,
// gdje je A_T[i][k] = Σ_λ cmf_i(λ)·E_T(λ)·b_k(λ), P = XYZ→sRGB, a referentno svjetlo Planck 6504 K
// (isto kao u cctGains). M(T) je normalizovana tako da bijela ima zeleni kanal 1 (kao cctGains).
// Za razliku od dijagonalnog modela (cctGains), M(T) ima vandijagonalne članove, pa ni jedna dijagonalna
// korekcija nije tačna. Ograničenje: stvarni senzori kamere i stvarne refleksije nisu 3-dimenzionalni.
const g = (l, m, s1, s2) => { const t = (l - m) / (l < m ? s1 : s2); return Math.exp(-0.5 * t * t); };
export const cmf = l => [
  1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2),
  0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1),
  1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8)
];
export const planck = (l, T) => { const lm = l * 1e-9; return 1 / (lm ** 5 * (Math.exp(1.4388e-2 / (lm * T)) - 1)); };
export const BASIS = [[450, 35], [540, 40], [610, 45]];
const basis = (l, k) => Math.exp(-0.5 * ((l - BASIS[k][0]) / BASIS[k][1]) ** 2);
const XYZ2RGB = [[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]];
const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
function inv(m) { const [[a, b, c], [d, e, f], [g2, h, i]] = m; const A = e * i - f * h, B = -(d * i - f * g2), C = d * h - e * g2, det = a * A + b * B + c * C; return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g2) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g2) / det, (a * e - b * d) / det]]; }
function A_T(T) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let l = 380; l <= 730; l += 5) { const c = cmf(l), E = planck(l, T); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) A[i][k] += c[i] * E * basis(l, k); }
  return mul(XYZ2RGB, A);
}
const cache = new Map();
export function spectralMatrix(T) {
  if (cache.has(T)) return cache.get(T);
  let M = mul(A_T(T), inv(A_T(6504)));
  const wG = M[1][0] + M[1][1] + M[1][2]; M = M.map(r => r.map(v => v / wG));
  cache.set(T, M); return M;
}
// Refleksija površine iz linearnog sRGB pod referentnim svjetlom: težine baze w = (P·A_ref)⁻¹ · rgbLin.
// Vraća najmanju vrijednost refleksije na 380–730 nm (negativna = fizički nemoguća površina u ovom modelu).
export function reflectanceMin(rgbLin) {
  const w = inv(A_T(6504)).map(r => r[0] * rgbLin[0] + r[1] * rgbLin[1] + r[2] * rgbLin[2]);
  // skala: bijela (1,1,1) treba dati refleksiju ~1
  const ww = inv(A_T(6504)).map(r => r[0] + r[1] + r[2]);
  let mn = Infinity, mw = 0;
  for (let l = 380; l <= 730; l += 5) { let v = 0, vw = 0; for (let k = 0; k < 3; k++) { v += w[k] * basis(l, k); vw += ww[k] * basis(l, k); } mn = Math.min(mn, v); mw = Math.max(mw, vw); }
  return mn / mw;
}
