// Geometrija označenih područja (2.0.4). Čiste funkcije, bez DOM-a: rade u pregledniku, Web Workeru i Node testovima.
//
// Pokrivenost je ISKLJUČIVO geometrijska informacija: koliki dio fotografije (ili objekta koji je korisnik
// ogradio poligonom) je obuhvaćen označenim krugovima. Nije mjera kvaliteta boje ni zdravstvene sigurnosti,
// i za nju ne postoji validiran prag „dovoljno“.
//
// Model piksela: piksel (i, j) je kvadrat [i, i+1) × [j, j+1); pripada liku ako mu je CENTAR (i+0,5, j+0,5) u liku.
// Rasterske funkcije broje takve piksele tačno (bez uzorkovanja). Analitičke funkcije služe za provjeru.

const EPS = 1e-9;

// ---------- Analitički dio ----------
export const circleArea = r => Math.PI * r * r;

// Površina presjeka dva kruga (sočivo). d = rastojanje centara.
export function lensArea(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return circleArea(Math.min(r1, r2));
  const a = r1 * r1 * Math.acos(Math.max(-1, Math.min(1, (d * d + r1 * r1 - r2 * r2) / (2 * d * r1))));
  const b = r2 * r2 * Math.acos(Math.max(-1, Math.min(1, (d * d + r2 * r2 - r1 * r1) / (2 * d * r2))));
  const c = 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)));
  return a + b - c;
}

// Kružni odsječak: dio kruga poluprečnika r s druge strane tetive udaljene h od centra (0 <= h <= r).
export const segmentArea = (r, h) => h >= r ? 0 : r * r * Math.acos(h / r) - h * Math.sqrt(r * r - h * h);

// Tačna površina unije krugova (Greenova teorema po lukovima granice unije).
// Složenost O(n³) vremenski u najgorem slučaju (za svaki od n krugova: O(n) tačaka presjeka, sortiranje O(n log n),
// i za svaki od O(n) lukova provjera sredine luka prema n krugova); memorija O(n). (2.0.4 je pogrešno navodila O(n² log n).)
export function unionAreaExact(circles) {
  const cs = dedupe(circles.filter(c => c && c.r > 0));
  let area = 0;
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i];
    // Krug potpuno unutar drugog ne doprinosi granici.
    if (cs.some((b, j) => j !== i && Math.hypot(a.x - b.x, a.y - b.y) + a.r <= b.r + EPS)) continue;
    const ang = [0, 2 * Math.PI];
    for (let j = 0; j < cs.length; j++) {
      if (j === i) continue;
      const b = cs[j], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d >= a.r + b.r || d + b.r <= a.r || d < EPS) continue;
      const base = Math.atan2(b.y - a.y, b.x - a.x);
      const half = Math.acos(Math.max(-1, Math.min(1, (a.r * a.r + d * d - b.r * b.r) / (2 * a.r * d))));
      for (const t of [base - half, base + half]) ang.push(((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    }
    ang.sort((p, q) => p - q);
    for (let k = 0; k < ang.length - 1; k++) {
      const t1 = ang[k], t2 = ang[k + 1];
      if (t2 - t1 < 1e-12) continue;
      const tm = (t1 + t2) / 2, mx = a.x + a.r * Math.cos(tm), my = a.y + a.r * Math.sin(tm);
      if (cs.some((b, j) => j !== i && Math.hypot(mx - b.x, my - b.y) < b.r - EPS)) continue; // luk je unutar drugog kruga
      area += 0.5 * (a.r * a.r * (t2 - t1) + a.x * a.r * (Math.sin(t2) - Math.sin(t1)) - a.y * a.r * (Math.cos(t2) - Math.cos(t1)));
    }
  }
  return area;
}
function dedupe(cs) {
  const out = [];
  for (const c of cs) if (!out.some(o => Math.abs(o.x - c.x) < EPS && Math.abs(o.y - c.y) < EPS && Math.abs(o.r - c.r) < EPS)) out.push(c);
  return out;
}

// Površina poligona (formula pertle). Tačna samo za jednostavan (nesamopresijecajući) poligon.
export function polygonArea(pts) {
  if (!pts || pts.length < 3) return 0;
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j].x * pts[i].y - pts[i].x * pts[j].y);
  return Math.abs(s) / 2;
}
export function polygonPerimeter(pts) {
  if (!pts || pts.length < 2) return 0;
  let p = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) p += Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
  return p;
}
// Da li je poligon jednostavan (granica bez samopresijecanja i bez dodira)? (2.0.5: ispravljeno)
// Pravila: uzastopne iste tačke (i zadnja = prva) se prvo uklanjaju, jer ne mijenjaju oblik. Poslije toga
// poligon NIJE jednostavan ako: ima manje od 3 tačke; ima površinu 0 (sve tačke na pravoj); dvije nesusjedne
// ivice imaju bilo kakvu zajedničku tačku (pravi presjek, dodir vrhom, T-dodir, kolinearno preklapanje,
// ponovljen nesusjedni vrh); dvije susjedne ivice se preklapaju dalje od zajedničkog vrha (šiljak unazad).
// Kolinearni uzastopni vrhovi na istoj pravoj u istom smjeru su dozvoljeni. Složenost O(m²).
export function polygonIsSimple(pts) {
  if (!pts) return false;
  const q = [];
  for (const p of pts) if (!q.length || q[q.length - 1].x !== p.x || q[q.length - 1].y !== p.y) q.push(p);
  while (q.length > 1 && q[0].x === q[q.length - 1].x && q[0].y === q[q.length - 1].y) q.pop();
  const n = q.length;
  if (n < 3 || !(polygonArea(q) > 0)) return false;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const sgn = v => v > 0 ? 1 : v < 0 ? -1 : 0;
  const onSeg = (a, b, p) => Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
  // Zatvoreni presjek dužina (uključuje dodir i kolinearno preklapanje).
  const touch = (p1, p2, p3, p4) => {
    const d1 = sgn(cross(p3, p4, p1)), d2 = sgn(cross(p3, p4, p2)), d3 = sgn(cross(p1, p2, p3)), d4 = sgn(cross(p1, p2, p4));
    if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    return (d1 === 0 && onSeg(p3, p4, p1)) || (d2 === 0 && onSeg(p3, p4, p2)) || (d3 === 0 && onSeg(p1, p2, p3)) || (d4 === 0 && onSeg(p1, p2, p4));
  };
  for (let i = 0; i < n; i++) {
    const a = q[i], b = q[(i + 1) % n], c = q[(i + 2) % n];
    // Susjedne ivice a→b i b→c: preklapanje postoji ako su kolinearne i c ide nazad preko b.
    if (cross(a, b, c) === 0 && ((c.x - b.x) * (a.x - b.x) + (c.y - b.y) * (a.y - b.y)) > 0) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // zadnja i prva ivica su susjedne
      if (touch(a, b, q[j], q[(j + 1) % n])) return false;
    }
  }
  return true;
}

// 2.0.5: pozicije piksela koje mjerenje boje STVARNO uzorkuje (ista mreža kao regionPixels u image.js:
// cijeli pikseli (xx, yy) u kvadratu oko kruga, korak max(1, ⌊r/60⌋), uslov (xx−x)² + (yy−y)² ≤ r²).
// Služi da se u interfejsu odvoji geometrijski obuhvat (unija krugova) od stvarno uzorkovanih piksela.
// Vraća { perRegion: [broj po krugu], sum, unique }. Pikseli u preklapanju se u 'sum' broje za svaki krug.
export function sampledPositions(circles, W, H) {
  const seen = new Set(), perRegion = []; let sum = 0;
  for (const c of circles || []) {
    let n = 0;
    if (c && c.r > 0) {
      const { x, y, r } = c;
      const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r));
      const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(H - 1, Math.ceil(y + r));
      const step = Math.max(1, Math.floor(r / 60));
      for (let yy = y0; yy <= y1; yy += step) for (let xx = x0; xx <= x1; xx += step) {
        const dx = xx - x, dy = yy - y;
        if (dx * dx + dy * dy > r * r) continue;
        n++; seen.add(yy * W + xx);
      }
    }
    perRegion.push(n); sum += n;
  }
  return { perRegion, sum, unique: seen.size };
}

// ---------- Rasterski dio (tačno prebrojavanje piksela) ----------
// Raspon piksela reda y (centar y+0,5) unutar kruga, ograničen na [0, W-1]. Vraća [x0, x1] ili null.
export function circleRowSpan(c, y, W) {
  const dy = y + 0.5 - c.y, q = c.r * c.r - dy * dy;
  if (q < 0) return null;
  const h = Math.sqrt(q);
  const x0 = Math.max(0, Math.ceil(c.x - h - 0.5)), x1 = Math.min(W - 1, Math.floor(c.x + h - 0.5));
  return x0 <= x1 ? [x0, x1] : null;
}
// Rasponi reda y unutar poligona (pravilo par-nepar), ograničeni na [0, W-1].
export function polygonRowSpans(pts, y, W) {
  const yc = y + 0.5, xs = [];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j], b = pts[i];
    if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) xs.push(a.x + (yc - a.y) * (b.x - a.x) / (b.y - a.y));
  }
  xs.sort((p, q) => p - q);
  const out = [];
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const x0 = Math.max(0, Math.ceil(xs[k] - 0.5)), x1 = Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
    if (x0 <= x1) out.push([x0, x1]);
  }
  return out;
}
const spanLen = s => s.reduce((a, [p, q]) => a + q - p + 1, 0);
function mergeSpans(spans) {
  if (!spans.length) return [];
  spans.sort((p, q) => p[0] - q[0]);
  const out = [[...spans[0]]];
  for (let k = 1; k < spans.length; k++) {
    const last = out[out.length - 1], s = spans[k];
    if (s[0] <= last[1] + 1) last[1] = Math.max(last[1], s[1]); else out.push([...s]);
  }
  return out;
}
function intersectSpans(A, B) {
  const out = []; let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    const lo = Math.max(A[i][0], B[j][0]), hi = Math.min(A[i][1], B[j][1]);
    if (lo <= hi) out.push([lo, hi]);
    if (A[i][1] < B[j][1]) i++; else j++;
  }
  return out;
}
// Pikseli pokriveni sa 2 ili više krugova u jednom redu (prebrojavanje dubine po događajima).
function multiCount(spans) {
  const ev = [];
  for (const [a, b] of spans) { ev.push([a, 1]); ev.push([b + 1, -1]); }
  ev.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  let depth = 0, last = 0, n = 0;
  for (const [x, d] of ev) { if (depth >= 2) n += x - last; depth += d; last = x; }
  return n;
}

// Glavna funkcija. circles: [{x, y, r}] u pikselima radne slike; polygon: [{x, y}] ili null.
// Vraća prebrojane piksele i procente sa jasno definisanim imeniocima (null kad je imenilac 0).
export function coverageGeometry(circles, W, H, polygon = null) {
  const cs = (circles || []).filter(c => c && c.r > 0 && isFinite(c.x) && isFinite(c.y));
  const poly = polygon && polygon.length >= 3 ? polygon : null;
  let sumPx = 0, unionPx = 0, multiPx = 0, objectPx = 0, insidePx = 0;
  const y0 = Math.max(0, Math.min(...cs.map(c => Math.floor(c.y - c.r)), poly ? Math.min(...poly.map(p => Math.floor(p.y))) : Infinity));
  const y1 = Math.min(H - 1, Math.max(...cs.map(c => Math.ceil(c.y + c.r)), poly ? Math.max(...poly.map(p => Math.ceil(p.y))) : -Infinity));
  for (let y = y0; y <= y1; y++) {
    const spans = [];
    for (const c of cs) { const s = circleRowSpan(c, y, W); if (s) spans.push(s); }
    sumPx += spanLen(spans);
    const u = mergeSpans(spans.map(s => [...s]));
    unionPx += spanLen(u);
    if (spans.length > 1) multiPx += multiCount(spans);
    if (poly) {
      const ps = polygonRowSpans(poly, y, W);
      objectPx += spanLen(ps);
      insidePx += spanLen(intersectSpans(u, ps));
    }
  }
  const photoPx = W * H, pct = (k, n) => n > 0 ? 100 * k / n : null;
  return {
    circles: cs.length, photoPx, sumPx, unionPx, multiPx,
    // Udio fotografije obuhvaćen unijom krugova (jedinstveni pikseli).
    photoPct: pct(unionPx, photoPx),
    // Preklapanje: udio jedinstvene površine koju pokrivaju 2 ili više kruga.
    overlapPct: pct(multiPx, unionPx),
    // Suvišno označeno: koliko je zbir površina krugova veći od unije (dvostruko brojanje), u % zbira.
    redundantPct: pct(sumPx - unionPx, sumPx),
    object: poly ? {
      px: objectPx, simple: polygonIsSimple(poly), areaAnalytic: polygonArea(poly),
      // Eksperimentalno: udio objekta (poligona) obuhvaćen krugovima.
      coveredPx: insidePx, coveredPct: pct(insidePx, objectPx),
      // Dio označene površine koji je van objekta.
      outsidePx: unionPx - insidePx, outsidePct: pct(unionPx - insidePx, unionPx)
    } : null
  };
}

// Maska unije (Uint8Array W×H, 1 = pokriveno) za crtanje poluprovidnog sloja.
export function unionMask(circles, W, H) {
  const m = new Uint8Array(W * H);
  for (const c of circles || []) {
    if (!c || !(c.r > 0)) continue;
    for (let y = Math.max(0, Math.floor(c.y - c.r)); y <= Math.min(H - 1, Math.ceil(c.y + c.r)); y++) {
      const s = circleRowSpan(c, y, W); if (!s) continue;
      m.fill(1, y * W + s[0], y * W + s[1] + 1);
    }
  }
  return m;
}
