// Dodatna provjera (G-02, G-08): smeđkaste površine koje nisu stolica i odbacivanje bijele reference pod toplim svjetlom.
// Upotreba: node povrsine-i-referenca.mjs <folder_aplikacije>
// 2.0.2: dodat ishod od početka do kraja (sve "ne", Bristol 4) bez potvrde, sa pogrešnom potvrdom "da" i sa ispravnim "ne".
import { pathToFileURL } from 'node:url'; import path from 'node:path';
import { render, cctGains } from '../../test-data/generator/scene.mjs';
const APP = process.argv[2];
const I = await import(pathToFileURL(path.join(APP, 'js/image.js')).href);
const RU = await import(pathToFileURL(path.join(APP, 'js/rules.js')).href);
const e2e = s => {
  const cats = s.grade === 'nedovoljan' ? [] : s.cats;
  const answers = {}; for (const k of RU.EMERGENCY) answers[k] = 'ne'; for (const k of RU.contextQuestions(cats, 4)) answers[k] = 'ne';
  const d = RU.decide({ color: { source: 'foto', grade: s.grade, coverage: s.coverage, confirmed: s.confirmed, marked: s.total - (s.excluded || 0), excluded: s.excluded || 0, excludedSus: s.excludedSus || [], cats, mainCats: s.mainCats, onlyBrown: s.onlyBrown, sus: s.sus }, bristol: 4, answers });
  return `${d.level ?? 'null'}|${d.kind}`;
};
const out = { referenca: [], povrsine: [] };
for (const T of [2200, 2700, 3000, 3500]) {
  const { img, g } = render({ stool: [120, 72, 38], gains: cctGains(T), seed: 3 });
  const a = I.analyze(img, { regions: [{ id: 1, x: g.stoolPoint.x, y: g.stoolPoint.y, r: g.regionR }], reference: { x: g.whitePoint.x, y: g.whitePoint.y, r: 12, kind: 'bijela' } });
  out.referenca.push({ cct: T, ref: a.refCheck.ref.map(Math.round), valid: a.refCheck.valid, problems: a.refCheck.problems, wb: a.wb.source });
}
for (const [n, c] of [['bez_plocica', [200, 170, 130]], ['drvo', [150, 100, 60]], ['karton', [170, 130, 90]], ['koza', [210, 160, 130]], ['tamno_drvo', [90, 60, 40]], ['siva_plocica', [128, 128, 128]]]) {
  const { img, g } = render({ stool: c, seed: 5 });
  const pts = [g.stoolPoint, ...g.line.filter((_, i) => i % 20 === 5).slice(0, 2).map(p => ({ x: Math.round(p[0]), y: Math.round(p[1]) }))];
  const reg = st => pts.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: g.regionR, stool: st }));
  const a = I.analyze(img, { regions: reg(null) });
  const row = { povrsina: n, rgb: c, kategorije: a.summary.cats, kvalitet: a.summary.grade, samo_smeda: a.summary.onlyBrown, ishod_bez_potvrde: e2e(a.summary) };
  if (a.photoGrade) {
    row.ishod_pogresno_da = e2e(I.analyze(img, { regions: reg('da') }).summary);
    row.ishod_ispravno_ne = e2e(I.analyze(img, { regions: reg('ne') }).summary);
  }
  out.povrsine.push(row);
}
console.log(JSON.stringify(out, null, 1));
