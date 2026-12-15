// Kolorimetrija: sRGB <-> linearno, HSV, CIELAB, klasifikacija boje.
// Čiste funkcije, bez DOM-a: rade u glavnom threadu, Web Workeru i Node testovima.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const fromLin = v => { v = clamp(v, 0, 1); return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); };

export function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: mx ? d / mx : 0, v: mx / 255 };
}

export function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); v = clamp(v, 0, 1);
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

// CIELAB (D65)
export function lab(r, g, b) {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  let X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  X = f(X); Y = f(Y); Z = f(Z);
  return { L: 116 * Y - 16, a: 500 * (X - Y), b: 200 * (Y - Z) };
}

export const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const hex = rgb => '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');

// Kategorije. sev = redoslijed važnosti za zbirni opis (veće = važnije), sus = moguća krv.
export const CATS = {
  crna:        { sev: 9, sus: true },
  tamnocrvena: { sev: 8, sus: true },
  crvena:      { sev: 7, sus: true },
  crvenkasta:  { sev: 6, sus: true },
  blijeda:     { sev: 5, sus: false },
  neodredjena: { sev: 4, sus: false },
  zuta:        { sev: 3, sus: false },
  zelena:      { sev: 2, sus: false },
  plava:       { sev: 1, sus: false },
  smeda:       { sev: 0, sus: false }
};
export const CAT_KEYS = Object.keys(CATS);
export const isSus = c => !!(CATS[c] && CATS[c].sus);

// Osnovna klasifikacija jednog (korigovanog) piksela ili medijane.
export function classify(r, g, b) {
  const { h, s, v } = hsv(r, g, b);
  const red = h >= 335 || h < 12, mag = h >= 300 && h < 335;
  if (v < 0.16) return (red || mag) && s > 0.5 ? 'tamnocrvena' : 'crna';
  if (s < 0.22) return v < 0.38 ? 'crna' : 'blijeda';
  if (red || mag) return v < 0.42 ? 'tamnocrvena' : 'crvena';
  if (h < 17) return s > 0.5 ? 'crvenkasta' : 'smeda';
  if (h < 42) return v > 0.65 && s < 0.35 ? 'blijeda' : 'smeda';
  if (h < 70) return v >= 0.45 && s > 0.35 ? 'zuta' : 'smeda';
  if (h < 170) return 'zelena';
  return 'plava';
}

// Klasifikacija sa provjerom granice: male promjene nijanse, zasićenosti i svjetline.
// Ako daju različite kategorije, boja je granična i vraćaju se sve kandidatske kategorije.
export function classifyRobust(rgb) {
  const base = classify(...rgb);
  const { h, s, v } = hsv(...rgb);
  const set = new Set([base]);
  for (const dh of [-3, 0, 3]) for (const ds of [-0.05, 0, 0.05]) for (const dv of [-0.03, 0, 0.03]) {
    set.add(classify(...hsvToRgb(h + dh, s + ds, v + dv)));
  }
  const candidates = [...set].sort((a, b) => CATS[b].sev - CATS[a].sev);
  return { cat: base, borderline: set.size > 1, candidates };
}

// Opis riječima (ključevi za prevod) iz CIELAB vrijednosti.
export function words(L) {
  return [
    L.L < 20 ? 'w_vdark' : L.L < 40 ? 'w_dark' : L.L < 65 ? 'w_mid' : 'w_light',
    L.a > 30 ? 'w_red3' : L.a > 15 ? 'w_red2' : L.a > 5 ? 'w_red1' : L.a < -5 ? 'w_greenish' : 'w_red0',
    L.b > 30 ? 'w_yel3' : L.b > 15 ? 'w_yel2' : L.b > 5 ? 'w_yel1' : L.b < -5 ? 'w_blueish' : 'w_yel0'
  ];
}
