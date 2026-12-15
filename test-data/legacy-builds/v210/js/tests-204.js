// Testovi dodati u 2.0.4: geometrija (poređenje sa analitičkim rješenjima), opisna statistika boje,
// eksperimentalni K-means i migracija zapisa. Rade u Node-u i u Razvojnom režimu preglednika.
// Tehnička provjera koda; nije klinička validacija.

import { circleArea, lensArea, segmentArea, unionAreaExact, polygonArea, polygonPerimeter, polygonIsSimple, coverageGeometry, unionMask } from './geometry.js';
import { percentile, describe, regionColorStats, categoryStability, kmeansLab, hueAngle } from './colorstats.js';
import { lab } from './color.js';
import { sanitizeEntry, migrateEntry, migrateEntries, inferAlgo, SCHEMA, RULES_VERSION, APP_VERSION, recomputeEntry, toCSV } from './data.js';
import { MemStore, migrateStore } from './store.js';
import { buildPdf, makeEncoding } from './pdf.js';

const ok = (c, msg) => { if (!c) throw new Error(msg); };
const near = (a, b, tol, what) => ok(Math.abs(a - b) <= tol, `${what}: ${a} ≠ ${b} (tolerancija ${tol})`);
// Nezavisno brojanje piksela "grubom silom": piksel (i, j) pripada obliku ako je njegov centar (i+0.5, j+0.5) unutra.
function brute(W, H, inside) { let n = 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (inside(i + 0.5, j + 0.5)) n++; return n; }
const inCircle = c => (x, y) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r;
const inAny = cs => (x, y) => cs.some(c => inCircle(c)(x, y));
// Tolerancija rasterizacije prema analitičkoj površini: greška uzorkovanja centrom piksela raste sa obimom.
// Empirijska granica (nije teorijski dokaz): |raster − analitički| ≤ max(8, 0,1 · obim). Raster se zato još i
// upoređuje TAČNO sa nezavisnim brojanjem grubom silom.
const rasterTol = (perimeter) => Math.max(8, 0.1 * perimeter);

const W = 400, H = 300;
const geo = (cs, poly) => coverageGeometry(cs, W, H, poly);

export const suites204 = [
  { name: 'Geometrija pokrivenosti: analitička rješenja (2.0.4)', kind: 'algoritam', tests: [
    { name: 'Jedan krug: raster = gruba sila; ≈ πr²', fn: () => {
      const c = { x: 200.3, y: 150.7, r: 60 }, g = geo([c]);
      ok(g.unionPx === brute(W, H, inCircle(c)), `raster ${g.unionPx} vs gruba sila`);
      near(g.unionPx, circleArea(60), rasterTol(2 * Math.PI * 60), 'krug');
      near(unionAreaExact([c]), circleArea(60), 1e-9, 'Green, jedan krug');
    } },
    { name: 'Identični krugovi: unija = jedan krug, preklapanje 100 %, suvišno 50 %', fn: () => {
      const c = { x: 200, y: 150, r: 50 }, g = geo([c, { ...c }]);
      near(unionAreaExact([c, { ...c }]), circleArea(50), 1e-9, 'analitički');
      ok(g.unionPx === geo([c]).unionPx, 'unija'); ok(g.overlapPct === 100, 'overlap ' + g.overlapPct); ok(g.redundantPct === 50, 'suvišno ' + g.redundantPct);
    } },
    { name: 'Tangentni krugovi (d = r1 + r2): presjek 0, unija = zbir', fn: () => {
      const a = { x: 120, y: 150, r: 50 }, b = { x: 220, y: 150, r: 50 };
      ok(lensArea(50, 50, 100) === 0, 'sočivo'); near(unionAreaExact([a, b]), 2 * circleArea(50), 1e-6, 'Green');
      const g = geo([a, b]); ok(g.unionPx === brute(W, H, inAny([a, b])), 'raster'); ok(g.multiPx <= 1, 'preklopljenih piksela ' + g.multiPx);
    } },
    { name: 'Djelimično preklopljeni krugovi: Green = formula sočiva; raster ≈ analitički', fn: () => {
      const a = { x: 170, y: 150, r: 60 }, b = { x: 230, y: 160, r: 45 }, d = Math.hypot(60, 10);
      const L = lensArea(60, 45, d), U = circleArea(60) + circleArea(45) - L;
      near(unionAreaExact([a, b]), U, 1e-6, 'Green vs formula');
      const g = geo([a, b]); ok(g.unionPx === brute(W, H, inAny([a, b])), 'raster vs gruba sila');
      near(g.unionPx, U, rasterTol(2 * Math.PI * 105), 'unija'); near(g.multiPx, L, rasterTol(2 * Math.PI * 60), 'presjek');
    } },
    { name: 'Krug potpuno unutar drugog: unija = veći krug', fn: () => {
      const a = { x: 200, y: 150, r: 80 }, b = { x: 220, y: 140, r: 30 };
      near(unionAreaExact([a, b]), circleArea(80), 1e-6, 'Green'); near(lensArea(80, 30, Math.hypot(20, 10)), circleArea(30), 1e-9, 'sočivo');
      const g = geo([a, b]); ok(g.unionPx === geo([a]).unionPx, 'raster unija'); near(g.overlapPct, 100 * geo([b]).unionPx / g.unionPx, 1e-9, 'overlap');
    } },
    { name: 'Tri kruga (centri u vrhovima jednakostraničnog trougla stranice r): unija = (3π/2 + √3)·r²', fn: () => {
      const r = 60, cs = [{ x: 200, y: 120, r }, { x: 200 + r, y: 120, r }, { x: 200 + r / 2, y: 120 + r * Math.sqrt(3) / 2, r }];
      const exact = (3 * Math.PI / 2 + Math.sqrt(3)) * r * r;
      near(unionClosedForm(r), exact, 1e-6, 'inkluzija-ekskluzija vs zatvorena forma');
      near(unionAreaExact(cs), exact, 1e-6, 'Green vs zatvorena forma');
      const g = coverageGeometry(cs, 500, 400); ok(g.unionPx === brute(500, 400, inAny(cs)), 'raster vs gruba sila');
      near(g.unionPx, exact, rasterTol(3 * 2 * Math.PI * r), 'raster vs analitički');
    } },
    { name: 'Više preklopljenih krugova (10, nasumično, seed): raster = gruba sila; ≈ Green', fn: () => {
      let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
      const cs = Array.from({ length: 10 }, () => ({ x: 80 + rnd() * 240, y: 60 + rnd() * 180, r: 20 + rnd() * 40 }));
      const g = geo(cs); ok(g.unionPx === brute(W, H, inAny(cs)), 'raster vs gruba sila');
      near(g.unionPx, unionAreaExact(cs), rasterTol(cs.reduce((a, c) => a + 2 * Math.PI * c.r, 0)), 'raster vs Green');
      ok(g.sumPx >= g.unionPx && g.multiPx <= g.unionPx, 'odnosi');
    } },
    { name: 'Krug presječen ivicom slike: = πr² − odsječak', fn: () => {
      const c = { x: 30, y: 150, r: 60 }, A = circleArea(60) - segmentArea(60, 30);
      const g = geo([c]); ok(g.unionPx === brute(W, H, inCircle(c)), 'raster'); near(g.unionPx, A, rasterTol(2 * Math.PI * 60), 'odsječak');
    } },
    { name: 'Krug u uglu slike (centar u uglu): = πr²/4', fn: () => {
      const g = geo([{ x: 0, y: 0, r: 100 }]); near(g.unionPx, circleArea(100) / 4, rasterTol(Math.PI * 50 + 200), 'četvrtina');
    } },
    { name: 'Krug potpuno van slike: 0 piksela, procenat 0', fn: () => { const g = geo([{ x: -200, y: -200, r: 50 }]); ok(g.unionPx === 0 && g.photoPct === 0 && g.overlapPct === null, JSON.stringify(g)); } },
    { name: 'Nepravilan (konkavan) poligon: shoelace i raster = gruba sila', fn: () => {
      const P = [{ x: 50, y: 40 }, { x: 330, y: 60 }, { x: 260, y: 140 }, { x: 350, y: 250 }, { x: 120, y: 270 }, { x: 160, y: 150 }];
      const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
      const g = geo([{ x: 200, y: 150, r: 40 }], P);
      ok(polygonIsSimple(P), 'jednostavan'); near(g.object.px, brute(W, H, inside), 0, 'raster vs gruba sila');
      near(g.object.px, Math.abs(polygonArea(P)), rasterTol(polygonPerimeter(P)), 'shoelace');
    } },
    { name: 'L-poligon (tačna površina 50000): raster tačno', fn: () => {
      const P = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 300 }, { x: 0, y: 300 }];
      const g = coverageGeometry([{ x: 50, y: 50, r: 40 }], 400, 400, P);
      ok(Math.abs(polygonArea(P)) === 50000 && g.object.px === 50000, `${polygonArea(P)} / ${g.object.px}`);
      ok(g.object.outsidePx === 0, 'krug je unutar L');
    } },
    { name: 'Samopresijecajući poligon (leptir): označen kao nejednostavan, pravilo par-nepar', fn: () => {
      const P = [{ x: 100, y: 100 }, { x: 300, y: 200 }, { x: 300, y: 100 }, { x: 100, y: 200 }];
      const g = geo([], P); ok(!polygonIsSimple(P) && g.object.simple === false, 'simple');
      near(g.object.px, 2 * 0.5 * 100 * 100, rasterTol(polygonPerimeter(P)), 'dva trougla (2 × 5000)'); ok(Math.abs(polygonArea(P)) < 1e-9, 'shoelace daje 0 za simetričan leptir, zato se koristi raster');
    } },
    { name: 'Prazan izbor: nula krugova, bez poligona, poligon < 3 tačke', fn: () => {
      const g = geo([]); ok(g.unionPx === 0 && g.photoPct === 0 && g.overlapPct === null && g.redundantPct === null && g.object === null, JSON.stringify(g));
      ok(geo([], [{ x: 1, y: 1 }, { x: 5, y: 5 }]).object === null, 'poligon sa 2 tačke');
      ok(unionAreaExact([]) === 0 && polygonArea([]) === 0, 'analitički prazno');
      ok(geo([{ x: 10, y: 10, r: 0 }]).circles === 0, 'krug r=0 se ignoriše');
    } },
    { name: 'Pokrivenost objekta: krug unutar kvadrata = πr²/a²', fn: () => {
      const P = [{ x: 100, y: 50 }, { x: 300, y: 50 }, { x: 300, y: 250 }, { x: 100, y: 250 }];
      const g = geo([{ x: 200, y: 150, r: 50 }], P);
      near(g.object.coveredPct, 100 * circleArea(50) / 40000, 0.2, 'udio objekta'); ok(g.object.outsidePct === 0, 'van objekta');
    } },
    { name: 'Maska unije = raster unije', fn: () => {
      const cs = [{ x: 100, y: 100, r: 30 }, { x: 130, y: 110, r: 25 }, { x: 390, y: 290, r: 20 }];
      const m = unionMask(cs, W, H); let n = 0; for (const v of m) n += v; ok(n === geo(cs).unionPx, `${n} vs ${geo(cs).unionPx}`);
    } },
  ] },
  { name: 'Opisna statistika boje i eksperimentalni K-means (2.0.4)', kind: 'algoritam', tests: [
    { name: 'Percentili (tip 7) na poznatom nizu', fn: () => {
      const s = Float64Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      near(percentile(s, 50), 5.5, 1e-12, 'P50'); near(percentile(s, 25), 3.25, 1e-12, 'P25'); near(percentile(s, 95), 9.55, 1e-12, 'P95'); near(percentile(s, 5), 1.45, 1e-12, 'P5');
      const d = describe([10, 1, 7, 3, 5]); near(d.iqr, d.p75 - d.p25, 0, 'IQR'); near(d.p50, 5, 0, 'medijana nesortiranog');
      ok(percentile(new Float64Array(0), 50) === null, 'prazno');
    } },
    { name: 'Jednobojno područje: disperzija 0, IQR 0, jedna nijansa', fn: () => {
      const px = Array.from({ length: 400 }, () => [120, 72, 38]), st = regionColorStats(px);
      ok(st.dispersion.deMedian < 1e-9 && st.dispersion.deP95 < 1e-9 && st.lab.every(d => d.iqr === 0), JSON.stringify(st.dispersion));
      const h = hueAngle(lab(120, 72, 38)); ok(st.hue.dominant.from <= h && h < st.hue.dominant.to && st.hue.secondary === null, 'nijansa');
      const cs = categoryStability(px, 'smeda'); ok(cs.mainShare === 1, 'udio glavne kategorije');
    } },
    { name: 'Dvije boje 70/30: dominantna i sekundarna nijansa po udjelu', fn: () => {
      const px = [...Array.from({ length: 700 }, () => [120, 72, 38]), ...Array.from({ length: 300 }, () => [60, 110, 50])];
      const st = regionColorStats(px); near(st.hue.dominant.share, 0.7, 1e-9, 'dominantna'); near(st.hue.secondary.share, 0.3, 1e-9, 'sekundarna');
    } },
    { name: 'Siva: akromatski udio 100 %, bez dominantne nijanse', fn: () => { const st = regionColorStats(Array.from({ length: 50 }, () => [128, 128, 128])); ok(st.hue.achromatic === 1 && st.hue.dominant === null, JSON.stringify(st.hue)); } },
    { name: 'K-means: deterministički (isti ulaz = isti izlaz) i pronalazi 3 razdvojene grupe', fn: () => {
      const cols = [[120, 72, 38], [40, 30, 25], [150, 40, 40]], pts = [];
      for (let i = 0; i < 900; i++) { const c = cols[i % 3]; const j = (i * 7) % 5 - 2; pts.push(lab(c[0] + j, c[1] + j, c[2])); }
      const a = kmeansLab(pts, 3), b = kmeansLab(pts.slice(), 3);
      ok(JSON.stringify(a) === JSON.stringify(b), 'nije deterministički'); ok(a.converged && a.k === 3, 'konvergencija');
      ok(a.clusters.every(c => Math.abs(c.share - 1 / 3) < 1e-9), 'udjeli ' + a.clusters.map(c => c.share));
      ok(a.pairs.every(p => p.de00 > 10), 'grupe razdvojene');
    } },
    { name: 'K-means: manje različitih boja nego k → manje grupa, prazan ulaz → null', fn: () => {
      const r = kmeansLab(Array.from({ length: 20 }, () => lab(120, 72, 38)), 3); ok(r.k === 1 && r.clusters[0].share === 1, JSON.stringify(r.k));
      ok(kmeansLab([], 3) === null, 'prazno');
    } },
  ] },
  { name: 'Migracija zapisa (2.0.4)', kind: 'podaci', tests: [
    { name: 'Zapis iz 2.0/2.0.1 (nivo 0 uz fotografiju) se ponovo računa; original i istorija sačuvani', fn: () => {
      const raw = { schema: 2, id: 'a1', ts: 1765700000000, date: '2026-12-14', time: '10:00', source: 'provjera', color: { source: 'foto', grade: 'dobar', cats: ['smeda'], regions: [{ cat: 'smeda', grade: 'dobar' }] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno_foto' };
      const r = migrateEntry(raw, { now: 1 });
      ok(r.status === 'changed' && r.entry.level !== 0, JSON.stringify(r.entry.level));
      ok(r.entry.orig.level === 0 && r.entry.orig.kind === 'uobicajeno_foto' && r.entry.orig.schema === 2 && r.entry.orig.algo.guess === '2.0.0-2.0.1', JSON.stringify(r.entry.orig));
      ok(r.entry.history.length === 1 && r.entry.history[0].from.level === 0 && r.entry.history[0].why === 'migracija', JSON.stringify(r.entry.history));
      ok(r.entry.ts === raw.ts && r.entry.date === raw.date && r.entry.id === raw.id && r.entry.schema === SCHEMA, 'identitet');
    } },
    { name: 'Idempotentnost: druga migracija ne mijenja ništa i ne dodaje istoriju', fn: () => {
      const raw = { schema: 2, id: 'a2', ts: 1765700000000, color: { source: 'foto', grade: 'dobar', cats: ['smeda'] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno_foto' };
      const r1 = migrateEntry(raw, { now: 1 }), r2 = migrateEntry(JSON.parse(JSON.stringify(r1.entry)), { now: 2 });
      ok(r2.status === 'current', r2.status);
      const m = migrateEntries([r1.entry, r1.entry]); ok(m.count.current === 2 && m.write.length === 0, JSON.stringify(m.count));
    } },
    { name: 'Nepromijenjena preporuka: samo oznaka verzije, bez stavke istorije', fn: () => {
      const raw = { schema: 2, id: 'a3', ts: 1765700000000, color: { source: 'foto', grade: 'dobar', coverage: 'djelimicna', confirmed: 1, cats: ['crna'], regions: [{ cat: 'crna', grade: 'dobar', stool: 'da' }] }, bristol: 4, answers: { ...allNo(), c_tar: 'ne', c_iron: 'ne', c_bism: 'ne', c_darkfood: 'ne', c_thin: 'ne' }, level: 3, kind: 'ok' };
      const r = migrateEntry(raw); ok(r.status === 'restamped' && r.entry.history.length === 0 && r.entry.algo.app === APP_VERSION, r.status);
    } },
    { name: 'v1 zapis: verzija 1.x, šema 0', fn: () => {
      const raw = { id: 'v1-1', ts: 1765700000000, source: 'migracija-v1', color: { source: 'foto', cats: ['crna'] }, bristol: 4, level: 3, kind: 'v1', schema: 2 };
      const r = migrateEntry(raw); ok(r.entry.orig.algo.rules === '1.x' && r.entry.orig.schema === 0 && inferAlgo(raw).app === '1.x', JSON.stringify(r.entry.orig));
    } },
    { name: 'Oštećen zapis (bez id-ja ili vremena) se ne mijenja i ne piše', fn: () => {
      const m = migrateEntries([{ smece: 1 }, { id: 'x' }, null, 'abc']); ok(m.count.invalid === 4 && m.write.length === 0, JSON.stringify(m.count));
    } },
    { name: 'Ručna izmjena: istorija i prvobitna preporuka ostaju poslije migracije', fn: () => {
      const raw = { schema: 2, id: 'a4', ts: 1765700000000, color: { source: 'nema', cats: [] }, bristol: 7, answers: allNo(), level: 1, kind: 'x', edited: true };
      const r1 = migrateEntry(raw, { now: 5 }); const e = { ...r1.entry, history: [...r1.entry.history, { at: 6, from: { level: 1, kind: 'x', rules: RULES_VERSION }, to: { level: 2, kind: 'y', rules: RULES_VERSION }, why: 'izmjena' }] };
      const r2 = migrateEntry(sanitizeEntry(e), { force: true, now: 7 });
      ok(r2.entry.orig.level === 1 && r2.entry.history.some(h => h.why === 'izmjena'), JSON.stringify(r2.entry.history));
    } },
    { name: 'Uvoz: podmetnut nivo se ponovo računa i bilježi kao "uvoz"', fn: () => {
      const e = sanitizeEntry({ id: 'u1', ts: 1765700000000, color: { source: 'foto', grade: 'dobar', coverage: 'dovoljna', cats: ['crna'] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno_foto' });
      const { entry, changed } = recomputeEntry(e); ok(changed && entry.history.at(-1).why === 'uvoz' && entry.orig.level === 0, JSON.stringify(entry.history));
    } },
    { name: 'MemStore: migracija u jednoj operaciji, rezervna kopija jednom, ponovno pokretanje bez promjena', fn: async () => {
      const s = new MemStore();
      await s.put({ schema: 2, id: 'm1', ts: 1765700000000, color: { source: 'foto', grade: 'dobar', cats: ['smeda'] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno_foto' });
      await s.put({ schema: 2, id: 'm2', ts: 1765700001000, color: { source: 'nema', cats: [] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno' });
      const c1 = await migrateStore(s, 'odrasla', 10), c2 = await migrateStore(s, 'odrasla', 20);
      ok(c1.checked === 2 && c1.changed + c1.restamped === 2, JSON.stringify(c1)); ok(c2.current === 2 && !c2.changed && !c2.restamped, JSON.stringify(c2));
      ok((await s.all()).length === 2, 'broj zapisa');
    } },
    { name: 'CSV: nove kolone (geometrija, verzija algoritma)', fn: () => {
      const csv = toCSV([sanitizeEntry({ id: 'c', ts: 1, color: { source: 'foto', grade: 'dobar', cats: ['smeda'], geo: { photoPct: 1.234, overlapPct: 0, objectPct: null } }, algo: { app: '2.0.4', rules: '2.0.3' } })], k => k);
      ok(csv.includes('csv_geo_photo') && csv.includes('csv_algo') && csv.includes('2.0.4 / 2.0.3') && csv.includes(';1.2;'), csv.slice(0, 300));
    } },
  ] },
  { name: 'PDF: tekstualni sloj (2.0.4)', kind: 'podaci', tests: [
    { name: 'Kodiranje: š/ž iz WinAnsi, č/ć/đ preko /Differences, nepoznat znak dobija slobodan kod', fn: () => {
      const E = makeEncoding(); const c = E.encode('šžčćđČĆĐ≥');
      ok(c[0] === 0x9A && c[1] === 0x9E, 'š ž'); ok(new Set(c.slice(2)).size === 7 && c.slice(2).every(v => v < 0x20 || [0x81, 0x8D, 0x8F, 0x90, 0x9D, 0x7F].includes(v)), JSON.stringify(c));
    } },
    { name: 'Struktura: nevidljiv tekst (3 Tr), dva fonta, ToUnicode; bez teksta PDF je kao ranije', fn: () => {
      const page = { jpeg: new Uint8Array([255, 216, 255, 217]), w: 1240, h: 1754, text: [{ s: 'Izvještaj: čaj, ćevap, đak', x: 100, y: 140, size: 22, bold: false }, { s: 'Naslov', x: 100, y: 60, size: 40, bold: true }] };
      const b = buildPdf([page], 'Izvjestaj', { measure: () => 500 }), s = new TextDecoder('latin1').decode(b);
      ok(s.includes('BT 3 Tr') && s.includes('/BaseFont /Helvetica-Bold') && s.includes('/ToUnicode 6 0 R') && s.includes('/ccaron') && s.includes('/dcroat'), 'struktura');
      ok(s.includes('<010D>') && s.includes('<0111>') && s.trim().endsWith('%%EOF'), 'cmap');
      const xref = +s.slice(s.lastIndexOf('startxref') + 10).trim().split(/\s/)[0]; ok(s.slice(xref, xref + 4) === 'xref', 'pomak xref tabele');
      const plain = new TextDecoder('latin1').decode(buildPdf([{ jpeg: page.jpeg, w: 1, h: 1 }]));
      ok(!plain.includes('/Font') && !plain.includes('BT'), 'bez teksta nema fontova');
    } },
  ] },
];
const EM = ['e_bleed', 'e_vomit', 'e_faint', 'e_shock', 'e_pain'];
function allNo() { return Object.fromEntries(EM.map(k => [k, 'ne'])); }
// Površina unije tri kruga poluprečnika r čiji su centri vrhovi jednakostraničnog trougla stranice r:
// U = 3πr² − 3·L(r, r, r) + T, gdje je T površina zajedničkog presjeka sva tri (Reuleauxov trougao): (π − √3)/2 · r².
function unionClosedForm(r) {
  const L = lensArea(r, r, r), T = (Math.PI - Math.sqrt(3)) / 2 * r * r;
  return 3 * circleArea(r) - 3 * L + T;
}
