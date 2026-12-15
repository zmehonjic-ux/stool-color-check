// Automatski testovi. Rade u pregledniku (Razvojni režim) i u Node-u (tests/run-tests.mjs).
// VAŽNO: ovi testovi provjeravaju TEHNIČKU ispravnost koda na nacrtanim (sintetičkim) slikama
// i dosljednost pravila. To NIJE klinička validacija i ne govori ništa o tačnosti na stvarnim fotografijama.

import { classify, classifyRobust, isSus, deltaE2000 } from './color.js';
import { analyze, globalQuality, autoWhite, summarize, NOISE_LIMITED } from './image.js';
import { scene } from './synth.js';
import { decide, consecutiveDays, EMERGENCY } from './rules.js';
import { sanitizeEntry, migrateV1, parseImport, csvCell, repeatAlerts, stats, addDays, isDate, recomputeEntry, toCSV } from './data.js';
import { buildPdf } from './pdf.js';
import { suites204 } from './tests-204.js';
import { suites205 } from './tests-205.js';
import { suites210 } from './tests-210.js';
import { suites211 } from './tests-211.js';

const ok = (c, msg) => { if (!c) throw new Error(msg); };

function run1(o, pick = 'stool', extra = {}) {
  const s = scene({ w: 360, h: 260, ...o });
  const p = pick === 'patch' ? s.patchPoint : pick === 'bg' ? s.bgPoint : pick === 'white' ? s.whitePoint : s.stoolPoint;
  const regions = [{ id: 1, x: p.x, y: p.y, r: extra.r || s.r }];
  if (extra.second) regions.push({ id: 2, x: s.patchPoint.x, y: s.patchPoint.y, r: extra.r2 || s.r });
  let reference = null;
  if (extra.refAt) { const q = s[extra.refAt]; reference = { x: q.x, y: q.y, r: 10, kind: extra.refKind || 'bijela' }; }
  return analyze(s.img, { regions, reference, gq: globalQuality(s.img), auto: autoWhite(s.img) });
}
const cat = res => res.regions[0].cat;
const colTest = (name, o, expect, extra) => ({ name, fn: () => {
  const r = run1(o, 'stool', extra);
  ok(r.regions[0].ok, 'područje odbijeno: ' + r.regions[0].reasons.join(','));
  const c = cat(r), list = [].concat(expect);
  ok(list.includes(c), `očekivano ${list.join('/')}, dobijeno ${c}`);
} });

const allNo = () => Object.fromEntries(EMERGENCY.map(k => [k, 'ne']));
const photo = (cats, grade = 'dobar', coverage = 'dovoljna', confirmed = 3) => ({ source: 'foto', grade, coverage, confirmed, cats, onlyBrown: cats.length === 1 && cats[0] === 'smeda', sus: cats.some(isSus) });
const REASSURE = /brown|uobicajen|normal/;

export const suites = [
  { name: 'Kolorimetrija i klasifikacija (sintetičke slike)', kind: 'algoritam', tests: [
    colTest('Svijetla smeđa', { stool: [150, 100, 55] }, 'smeda'),
    colTest('Srednja smeđa', { stool: [120, 72, 38] }, 'smeda'),
    { name: 'Tamnosmeđa: smeđa, ili neodređena sa smeđom među kandidatima (granica sa crvenkastom pri ±3 RGB)', fn: () => {
      const r = run1({ stool: [70, 42, 24] }), m = r.regions[0];
      ok(m.ok && (m.cat === 'smeda' || (m.cat === 'neodredjena' && m.candidates.includes('smeda'))), m.cat + ' ' + m.candidates);
    } },
    colTest('Vrlo tamna smeđa: smeđa ili neodređena, ne smije biti tiho "normalna" ako je granična', { stool: [42, 28, 18] }, ['smeda', 'neodredjena', 'crna']),
    colTest('Crna', { stool: [28, 24, 22] }, 'crna'),
    colTest('Svijetlocrvena', { stool: [200, 22, 28] }, 'crvena'),
    colTest('Tamnocrvena', { stool: [95, 18, 22] }, 'tamnocrvena'),
    { name: 'Crvenkastosmeđa se označava kao moguća krv', fn: () => {
      const r = run1({ stool: [140, 55, 35] }); ok(r.summary.sus, 'nije označeno kao moguća krv: ' + cat(r));
    } },
    colTest('Blijeda (bijelo-siva)', { stool: [185, 185, 180] }, 'blijeda'),
    colTest('Glinasta', { stool: [205, 190, 160] }, 'blijeda'),
    colTest('Sivkasta', { stool: [150, 150, 146] }, 'blijeda'),
    colTest('Žuta', { stool: [200, 160, 40] }, 'zuta'),
    colTest('Zelena', { stool: [70, 110, 40] }, 'zelena'),
    { name: 'Klasifikacija jednog piksela: crna/smeđa granica', fn: () => { ok(classify(20, 18, 16) === 'crna', 'crna'); ok(classify(120, 72, 38) === 'smeda', 'smeđa'); } }
  ] },
  { name: 'Osvjetljenje i kvalitet fotografije', kind: 'algoritam', tests: [
    colTest('Toplo (žuto) svjetlo: smeđa ostaje smeđa nakon korekcije', { stool: [120, 72, 38], light: [1, 0.86, 0.62] }, 'smeda'),
    colTest('Hladno (plavo) svjetlo: smeđa ostaje smeđa', { stool: [120, 72, 38], light: [0.82, 0.92, 1.12] }, 'smeda'),
    colTest('Toplo svjetlo: crna ostaje crna', { stool: [28, 24, 22], light: [1, 0.86, 0.62] }, 'crna'),
    { name: 'Premalo svjetla: klasifikacija se odbija', fn: () => { const r = run1({ exposure: 0.2 }); ok(r.grade === 'nedovoljan', 'kvalitet ' + r.grade); ok(r.summary.grade === 'nedovoljan', 'zbirno ' + r.summary.grade); } },
    { name: 'Preeksponirano: kvalitet nije dobar', fn: () => { const r = run1({ exposure: 2.6 }); ok(r.grade !== 'dobar', 'kvalitet ' + r.grade); } },
    { name: 'Zamućeno: kvalitet nije dobar', fn: () => { const r = run1({ blur: 6, noise: 0 }); ok(r.grade !== 'dobar', 'kvalitet ' + r.grade + ' blurVar ' + r.global.blurVar.toFixed(1)); } },
    { name: 'Sjena preko kruga: kvalitet ograničen', fn: () => { const r = run1({ shadow: true }); ok(r.regions[0].grade !== 'dobar', 'kvalitet ' + r.regions[0].grade); } },
    { name: 'Odsjaj: odsjajni pikseli se izbacuju, boja ostaje smeđa', fn: () => { const r = run1({ glare: true }); ok(r.regions[0].glareFrac > 0.05, 'odsjaj nije prepoznat'); ok(cat(r) === 'smeda', 'boja ' + cat(r)); } },
    { name: 'Pogrešno označena bijela referenca (na stolici): odbacuje se', fn: () => {
      const r = run1({}, 'stool', { refAt: 'stoolPoint' }); ok(r.notes.includes('g_ref_invalid'), 'referenca nije odbačena'); ok(r.wb.source === 'auto', 'nije vraćen automatski balans'); ok(cat(r) === 'smeda', 'boja ' + cat(r));
    } },
    { name: 'Ispravna bijela referenca: ručni balans', fn: () => { const r = run1({ light: [1, 0.86, 0.62] }, 'stool', { refAt: 'whitePoint' }); ok(r.wb.source === 'rucno', 'izvor ' + r.wb.source); ok(cat(r) === 'smeda', 'boja ' + cat(r)); } },
    { name: 'Pozadina označena kao stolica: odbija se', fn: () => { const r = run1({}, 'white'); ok(!r.regions[0].ok && r.regions[0].reasons.includes('r_background'), 'pozadina nije prepoznata: ' + r.regions[0].cat); } }
  ] },
  { name: 'Više područja i primjese', kind: 'algoritam', tests: [
    { name: 'Crvena mrlja unutar smeđeg kruga ne smije biti sakrivena', fn: () => {
      const s = scene({ w: 360, h: 260, patch: [200, 22, 28], patchR: 12 });
      const r = analyze(s.img, { regions: [{ id: 1, x: s.patchPoint.x + 10, y: s.patchPoint.y, r: 26 }] });
      ok(r.summary.sus, 'primjesa nije prijavljena; hist ' + JSON.stringify(r.regions[0].hist));
    } },
    { name: 'Malo područje druge boje, označeno malim krugom', fn: () => {
      const s = scene({ w: 360, h: 260, patch: [200, 22, 28], patchR: 9 });
      const r = analyze(s.img, { regions: [{ id: 1, x: s.patchPoint.x, y: s.patchPoint.y, r: 4 }] });
      ok(r.regions[0].ok && isSus(r.regions[0].cat), 'malo područje: ' + r.regions[0].cat + ' ' + r.regions[0].reasons);
    } },
    { name: 'Konfliktna područja (smeđe i crveno): zbirni opis bilježi razliku i moguću krv', fn: () => {
      const r = run1({ patch: [200, 22, 28], patchR: 22 }, 'stool', { second: true, r2: 8 });
      ok(r.summary.conflict, 'konflikt nije zabilježen'); ok(r.summary.sus, 'moguća krv nije zabilježena'); ok(r.summary.cats.includes('smeda'), 'smeđa nedostaje');
    } }
  ] },
  { name: 'Medicinska pravila (logika, ne klinička validacija)', kind: 'pravila', tests: [
    { name: 'Hitan simptom uz uobičajenu boju: HITNO', fn: () => { const d = decide({ color: photo(['smeda']), bristol: 4, answers: { ...allNo(), e_faint: 'da' } }); ok(d.level === 4, 'nivo ' + d.level); } },
    { name: 'Hitan simptom bez fotografije: HITNO', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, answers: { e_vomit: 'da' } }); ok(d.level === 4, 'nivo ' + d.level); } },
    { name: 'Hitan simptom uz lošu fotografiju: HITNO', fn: () => { const d = decide({ color: photo([], 'nedovoljan'), answers: { e_bleed: 'da' } }); ok(d.level === 4, 'nivo ' + d.level); } },
    { name: 'Loša fotografija, bez simptoma: nema umirujućeg zaključka', fn: () => { const d = decide({ color: photo([], 'nedovoljan'), answers: allNo() }); ok(d.level == null || d.level >= 1, 'nivo ' + d.level); ok(d.level !== 0, 'umirujuće'); } },
    { name: 'Ograničen kvalitet + smeđa: nema umirujućeg zaključka', fn: () => { const d = decide({ color: photo(['smeda'], 'ogranicen'), answers: allNo() }); ok(d.level !== 0, 'nivo 0 uz ograničen kvalitet'); } },
    { name: 'Neodgovorena hitna pitanja nisu "ne": nema umirujućeg zaključka', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 4, answers: {} }); ok(d.level == null && d.kind === 'fali_hitna', 'nivo ' + d.level + ' ' + d.kind); ok(d.provisional, 'nije preliminarno'); } },
    { name: 'Djelimično odgovorena pitanja: preliminarno', fn: () => { const d = decide({ color: photo(['crna']), answers: { e_bleed: 'ne' } }); ok(d.provisional, 'nije preliminarno'); ok(d.level >= 3, 'nivo ' + d.level); } },
    { name: '2.0.3: bez fotografije, sve "ne", tip 4: "nema prijavljenih znakova" je i dalje moguć', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 4, answers: allNo() }); ok(d.level === 0 && d.kind === 'bez_prijavljenih', d.level + ' ' + d.kind); } },
    { name: '2.0.3: nijedna kombinacija fotografije ne daje nivo 0', fn: () => { const cats = ['smeda', 'zuta', 'zelena', 'blijeda', 'neodredjena']; for (const g of ['dobar', 'ogranicen', 'nedovoljan']) for (const cv of ['nema', 'djelimicna', 'dovoljna']) for (const c of cats) { const d = decide({ color: { source: 'foto', grade: g, coverage: cv, confirmed: cv === 'dovoljna' ? 3 : 1, marked: 3, cats: [c], mainCats: [c], onlyBrown: c === 'smeda', sus: false, excludedSus: [] }, bristol: 4, answers: allNo(), ext: { pain: 0 } }); ok(d.level !== 0, g + ' ' + cv + ' ' + c + ' -> 0'); } } },
    { name: '2.0.3: smeđa, dobar kvalitet, dovoljna pokrivenost, sve "ne", tip 4: uz fotografiju nema nivoa 0', fn: () => { const d = decide({ color: photo(['smeda']), bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'foto_bez_zakljucka', d.level + ' ' + d.kind); ok(!d.reasons.some(r => REASSURE.test(r.k)), JSON.stringify(d.reasons)); } },
    { name: '"Nisam siguran" na hitnom pitanju: najmanje ljekar isti dan', fn: () => { const d = decide({ color: photo(['smeda']), answers: { ...allNo(), e_faint: 'nesig' } }); ok(d.level >= 3, 'nivo ' + d.level); } },
    { name: 'Crna + željezo: objašnjenje ne isključuje krv (najmanje LJEKAR USKORO)', fn: () => { const d = decide({ color: photo(['crna']), answers: { ...allNo(), c_tar: 'ne', c_iron: 'da' } }); ok(d.level === 2, 'nivo ' + d.level); ok(d.notes.includes('n_dont_stop_meds'), 'nema napomene o terapiji'); } },
    { name: 'Crna + katranasta: HITNO', fn: () => { const d = decide({ color: photo(['crna']), answers: { ...allNo(), c_tar: 'da' } }); ok(d.level === 4, 'nivo ' + d.level); } },
    { name: 'Crna, tekstura nepoznata: LJEKAR ISTI DAN', fn: () => { const d = decide({ color: photo(['crna']), answers: allNo() }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Crvena + cvekla: najmanje LJEKAR USKORO', fn: () => { const d = decide({ color: photo(['crvena']), answers: { ...allNo(), c_redfood: 'da' } }); ok(d.level === 2, 'nivo ' + d.level); } },
    { name: 'Crvena + lijek za razrjeđivanje krvi: LJEKAR ISTI DAN', fn: () => { const d = decide({ color: photo(['crvenkasta']), answers: { ...allNo(), c_thin: 'da' } }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Neodređena boja sa crnim kandidatom: najmanje ISTI DAN', fn: () => { const d = decide({ color: photo(['neodredjena', 'crna', 'smeda']), answers: allNo() }); ok(d.level >= 3, 'nivo ' + d.level); } },
    { name: 'Tip 7 + temperatura: ISTI DAN', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 7, answers: { ...allNo(), s_fever: 'da' } }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Tip 6 + crvena boja (krvavi proljev): ISTI DAN', fn: () => { const d = decide({ color: photo(['crvena']), bristol: 6, answers: { ...allNo(), c_redfood: 'da' } }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Blijeda + žutica: ISTI DAN', fn: () => { const d = decide({ color: photo(['blijeda']), answers: { ...allNo(), c_jaund: 'da' } }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Dijete: napomena o ograničenjima', fn: () => { const d = decide({ age: 'dijete', color: photo(['blijeda']), answers: allNo() }); ok(d.notes.includes('n_child') && d.notes.includes('n_child_pale'), 'nema napomene'); } },
    { name: 'Uvijek napomena o skrivenoj krvi', fn: () => { const d = decide({ color: photo(['smeda']), answers: allNo() }); ok(d.notes.includes('n_occult'), 'nema'); } },
    { name: 'Jak bol 9/10: ISTI DAN', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, answers: allNo(), ext: { pain: 9 } }); ok(d.level === 3, 'nivo ' + d.level); } },
    { name: 'Promjena 3+ sedmice: LJEKAR USKORO', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 6, answers: { ...allNo(), s_fever: 'ne', s_dehyd: 'ne' }, ext: { duration: 'd_3w_plus' } }); ok(d.level === 2, 'nivo ' + d.level); } },
    { name: 'Bez ikakvih podataka: nema zaključka', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, answers: allNo() }); ok(d.level == null, 'nivo ' + d.level); } }
  ] },
  { name: '2.0.2: pokrivenost, umirujući zaključci i boja', kind: 'pravila', tests: [
    { name: 'G-01: fotografija bez područja nije "bez fotografije": nema zaključka', fn: () => { const d = decide({ color: { source: 'foto', grade: 'nedovoljan', coverage: 'nema', cats: [] }, bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'nema_podrucja', d.level + ' ' + d.kind); ok(d.reasons.some(r => r.k === 'x_no_region'), 'nema x_no_region'); } },
    { name: 'Sva područja označena kao "nije stolica": poseban opis, bez zaključka', fn: () => { const d = decide({ color: { source: 'foto', grade: 'nedovoljan', coverage: 'nema', marked: 0, excluded: 2, cats: [] }, bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'nema_stolice' && d.reasons.some(r => r.k === 'x_all_excluded'), d.level + ' ' + d.kind); } },
    { name: 'Označena područja sva odbijena zbog kvaliteta: "boja nije izmjerena", ne "nije označeno"', fn: () => { const d = decide({ color: { source: 'foto', grade: 'nedovoljan', coverage: 'nema', marked: 2, cats: [] }, bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'nema_boje' && d.reasons.some(r => r.k === 'x_quality_bad'), d.level + ' ' + d.kind); } },
    { name: 'Djelimična pokrivenost (2 potvrđena područja) + smeđa: nema zaključka', fn: () => { const d = decide({ color: photo(['smeda'], 'dobar', 'djelimicna', 2), bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'nepotpuna_pokrivenost', d.level + ' ' + d.kind); } },
    { name: 'Ograničen kvalitet + dovoljna pokrivenost + smeđa: nema zaključka', fn: () => { const d = decide({ color: photo(['smeda'], 'ogranicen'), bristol: 4, answers: allNo() }); ok(d.level == null && d.kind === 'nema_boje', d.level + ' ' + d.kind); } },
    { name: 'Smeđa boja sama ne daje nivo (ni umirujući)', fn: () => { const d = decide({ color: photo(['smeda']), answers: allNo() }); ok(d.level == null && d.kind === 'samo_boja', d.level + ' ' + d.kind); } },
    { name: 'Ručno opisana smeđa sama ne daje nivo', fn: () => { const d = decide({ color: { source: 'opis', cats: ['smeda'] }, answers: allNo() }); ok(d.level == null, 'nivo ' + d.level); } },
    { name: 'Moguća krv uz djelimičnu pokrivenost i dalje podiže nivo', fn: () => { const d = decide({ color: photo(['smeda', 'crvena'], 'dobar', 'djelimicna', 1), answers: allNo() }); ok(d.level >= 3, 'nivo ' + d.level); } },
    { name: 'Nijedan razlog nikad ne kaže da je boja uobičajena (sve kategorije)', fn: () => {
      for (const c of ['smeda', 'zuta', 'zelena', 'blijeda', 'crna', 'crvena']) for (const g of ['dobar', 'ogranicen']) for (const cv of ['djelimicna', 'dovoljna']) {
        const d = decide({ color: photo([c], g, cv), bristol: 4, answers: allNo() });
        ok(!d.reasons.some(r => REASSURE.test(r.k)) && d.kind !== 'uobicajeno_foto', c + ' ' + g + ' ' + cv + ' ' + JSON.stringify(d.reasons));
      }
    } },
    { name: 'Isključeno područje sa crvenom nijansom daje napomenu', fn: () => { const d = decide({ color: { ...photo(['smeda']), excludedSus: [2] }, answers: allNo() }); ok(d.reasons.some(r => r.k === 'x_excluded_sus'), 'nema napomene'); } },
    { name: 'Pokrivenost: "ne" područje ne ulazi u boju; 3 potvrđena = dovoljna; 2 = djelimična', fn: () => {
      const s = scene({ w: 360, h: 260, patch: [200, 22, 28], patchR: 22 });
      const reg = (id, p, stool) => ({ id, x: p.x, y: p.y, r: 8, stool });
      const a = analyze(s.img, { regions: [reg(1, s.stoolPoint, 'da'), reg(2, { x: s.stoolPoint.x - 20, y: s.stoolPoint.y }, 'da'), reg(3, s.patchPoint, 'ne')] });
      ok(a.summary.coverage === 'djelimicna' && a.summary.excluded === 1 && !a.summary.sus && a.summary.excludedSus.includes(3), JSON.stringify(a.summary));
      const b = analyze(s.img, { regions: [reg(1, s.stoolPoint, 'da'), reg(2, { x: s.stoolPoint.x - 20, y: s.stoolPoint.y }, 'da'), reg(3, s.patchPoint, 'da')] });
      ok(b.summary.coverage === 'dovoljna' && b.summary.sus && b.summary.confirmed === 3, JSON.stringify(b.summary));
      ok(summarize([], 'dobar').coverage === 'nema', 'prazno');
    } },
    { name: 'Nepotvrđena područja se mjere (moguća krv se ne skriva), ali ne daju dovoljnu pokrivenost', fn: () => {
      const s = scene({ w: 360, h: 260, patch: [200, 22, 28], patchR: 22 });
      const a = analyze(s.img, { regions: [{ id: 1, x: s.patchPoint.x, y: s.patchPoint.y, r: 8 }] });
      ok(a.summary.sus && a.summary.coverage === 'djelimicna' && a.summary.unconfirmed === 1, JSON.stringify(a.summary));
    } }
  ] },
  { name: '2.0.2: šum, RGB perturbacije i CIEDE2000', kind: 'algoritam', tests: [
    { name: 'Osnovni pragovi classify() nisu promijenjeni (kontrolne tačke)', fn: () => {
      const pts = [[[120, 72, 38], 'smeda'], [[70, 42, 24], 'smeda'], [[28, 24, 22], 'crna'], [[95, 18, 22], 'tamnocrvena'], [[190, 30, 35], 'crvena'], [[140, 55, 35], 'crvena'], [[205, 190, 160], 'blijeda'], [[200, 160, 40], 'zuta'], [[70, 110, 40], 'zelena'], [[60, 60, 160], 'plava'], [[150, 60, 30], 'crvenkasta']];
      for (const [p, k] of pts) ok(classify(...p) === k, p + ' -> ' + classify(...p) + ' (očekivano ' + k + ')');
    } },
    { name: 'RGB ±3: tamnosmeđa blizu crvenkaste se označava kao granična', fn: () => { const r = classifyRobust([70, 42, 24]); ok(r.cat === 'smeda' && r.borderline && r.byRgb && r.candidates.includes('crvenkasta'), JSON.stringify(r)); } },
    { name: 'RGB ±3: stabilna srednja smeđa nije granična', fn: () => { const r = classifyRobust([120, 72, 38]); ok(!r.borderline, JSON.stringify(r)); } },
    { name: 'RGB ±3: svaka promjena kategorije unutar ±3 po kanalu je uhvaćena (mreža tačaka)', fn: () => {
      let miss = 0, n = 0;
      for (let R = 10; R < 250; R += 24) for (let G = 10; G < 250; G += 24) for (let B = 10; B < 250; B += 24) {
        const base = classify(R, G, B); let flip = false;
        for (const d of [[3, 0, 0], [-3, 0, 0], [0, 3, 0], [0, -3, 0], [0, 0, 3], [0, 0, -3]]) if (classify(R + d[0], G + d[1], B + d[2]) !== base) flip = true;
        if (flip) { n++; if (!classifyRobust([R, G, B]).borderline) miss++; }
      }
      ok(miss === 0, `propušteno ${miss} od ${n}`);
    } },
    { name: 'CIEDE2000: referentni parovi (Sharma, Wu, Dalal 2005), tolerancija 0,0001', fn: () => {
      const P = [[[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425], [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615], [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412], [[50, 0, 0], [50, -1, 2], 2.3669],
        [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792], [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195], [[50, 2.5, 0], [73, 25, -18], 27.1492], [[50, 2.5, 0], [61, -5, 29], 22.8977], [[50, 2.5, 0], [56, -27, -3], 31.903],
        [[50, 2.5, 0], [58, 24, 15], 19.4535], [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0], [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644], [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263], [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082]];
      const o = a => ({ L: a[0], a: a[1], b: a[2] });
      for (const [a, b, e] of P) { const d = deltaE2000(o(a), o(b)); ok(Math.abs(d - e) < 1e-4, `${a} / ${b}: ${d.toFixed(4)} umjesto ${e}`); ok(Math.abs(deltaE2000(o(b), o(a)) - d) < 1e-9, 'nije simetrično'); }
    } },
    { name: 'Šum: čista sintetička slika ima nizak procijenjeni šum', fn: () => { const r = run1({ noise: 0 }); ok(r.regions[0].noise.sigma < NOISE_LIMITED, 'σ ' + r.regions[0].noise.sigma); } },
    { name: 'Šum: jak šum spušta kvalitet i daje razlog r_noise', fn: () => { const r = run1({ noise: 30 }); const m = r.regions[0]; ok(m.grade !== 'dobar' && (m.reasons.includes('r_noise') || m.reasons.includes('r_noise_high')), m.grade + ' ' + m.reasons + ' σ ' + (m.noise && m.noise.sigma)); } }
  ] },
  { name: 'Podaci, datumi, uvoz i izvoz', kind: 'algoritam', tests: [
    { name: 'Uzastopni dani: 1, 2, 3', fn: () => ok(consecutiveDays(['2026-12-01', '2026-12-02', '2026-12-03']), 'nije prepoznato') },
    { name: 'Tri datuma unutar 72 h, ali ne uzastopna (1, 3, 4)', fn: () => ok(!consecutiveDays(['2026-12-01', '2026-12-03', '2026-12-04']), 'pogrešno uzastopno') },
    { name: 'Više zapisa istog dana nije više dana', fn: () => ok(!consecutiveDays(['2026-12-01', '2026-12-01', '2026-12-02']), 'pogrešno') },
    { name: 'Prelaz na ljetno računanje vremena (29. 3. 2026)', fn: () => ok(consecutiveDays(['2026-03-28', '2026-03-29', '2026-03-30']), 'DST greška') },
    { name: 'Upozorenje o ponavljanju samo za uzastopne dane', fn: () => {
      const mk = (d, c) => sanitizeEntry({ date: d, color: { source: 'foto', cats: [c] } });
      ok(repeatAlerts([mk('2026-12-01', 'crna'), mk('2026-12-02', 'crna'), mk('2026-12-03', 'crna')]).includes('crna'), 'nema upozorenja');
      ok(!repeatAlerts([mk('2026-12-01', 'crna'), mk('2026-12-03', 'crna'), mk('2026-12-04', 'crna')]).length, 'lažno upozorenje');
    } },
    { name: 'Oštećen zapis se čisti ili odbacuje', fn: () => {
      ok(sanitizeEntry(null) === null && sanitizeEntry([1]) === null, 'prihvaćeno smeće');
      const e = sanitizeEntry({ bristol: 99, date: 'x', color: { cats: ['<img onerror=1>', 'crna'] }, ext: { notes: 5, pain: '7' }, answers: { e_bleed: 'mozda', e_faint: 'da' } });
      ok(e.bristol === 7 && e.color.cats.length === 1 && e.ext.pain === 7 && !e.answers.e_bleed && e.answers.e_faint === 'da', JSON.stringify(e));
    } },
    { name: 'Migracija v1: probni zapisi se ne prenose', fn: () => {
      const m = migrateV1(JSON.stringify([{ t: 1765700000000, c: 'crna', b: 4, l: 3 }, { t: 1765700001000, c: 'smeda', demo: true }, 'smece']));
      ok(m.entries.length === 1 && m.skipped === 2 && m.entries[0].color.cats[0] === 'crna', JSON.stringify(m));
      ok(migrateV1('{{').error === 'parse', 'oštećen JSON');
    } },
    { name: 'Uvoz: pogrešan format se odbija', fn: () => { ok(!parseImport('[').ok, 'parse'); ok(!parseImport('{"a":1}').ok, 'format'); ok(parseImport('{"app":"provjera-stolice","entries":[{"date":"2026-12-01"}]}').entries.length === 1, 'ispravan'); } },
    { name: 'CSV: zaštita od formula', fn: () => { ok(csvCell('=HYPERLINK(1)') === "'=HYPERLINK(1)", csvCell('=1')); ok(csvCell('a;b') === '"a;b"', 'separator'); } },
    { name: 'Statistika: dani bez zapisa imaju 0', fn: () => { const s = stats([sanitizeEntry({ date: '2026-12-10', bristol: 4 })], 7, '2026-12-14'); ok(s.perDay.length === 7 && s.perDay.find(d => d.date === '2026-12-10').count === 1 && s.bristol[3] === 1, JSON.stringify(s.perDay)); } },
    { name: 'Datumi: addDays preko mjeseca', fn: () => ok(addDays('2026-02-27', 3) === '2026-03-02', addDays('2026-02-27', 3)) },
    { name: 'Datumi: nepostojeći datumi se odbijaju', fn: () => { ok(!isDate('2026-02-30') && !isDate('2026-99-99') && !isDate('2026-04-31') && isDate('2024-02-29') && !isDate('2025-02-29'), 'neispravan datum'); } },
    { name: 'CSV: formula nakon razmaka, tabulatora i novog reda (G-16)', fn: () => {
      ok(csvCell('  =1') === "'  =1", JSON.stringify(csvCell('  =1')));
      ok(csvCell('\t=1') === "'\t=1", JSON.stringify(csvCell('\t=1')));
      ok(csvCell(' @x') === "' @x", JSON.stringify(csvCell(' @x')));
      ok(csvCell('\n+1') === '"\'\n+1"', JSON.stringify(csvCell('\n+1')));
      ok(csvCell('\uFEFF-1') === "'\uFEFF-1", JSON.stringify(csvCell('\uFEFF-1')));
    } },
    { name: 'Uvoz: neispravan datum se broji (G-12)', fn: () => { const r = parseImport(JSON.stringify({ app: 'provjera-stolice', entries: [{ date: '2026-02-30', ts: 1765700000000 }, { date: '2026-12-01' }] })); ok(r.ok && r.fixedDates === 1 && r.entries.length === 2, JSON.stringify(r)); } },
    { name: 'Uvoz: podmetnut nivo 0 za crnu se ponovo računa (G-05)', fn: () => {
      const e = sanitizeEntry({ color: { source: 'foto', grade: 'dobar', coverage: 'dovoljna', cats: ['crna'] }, bristol: 4, answers: allNo(), level: 0, kind: 'uobicajeno_foto' });
      const { entry, changed } = recomputeEntry(e); ok(changed && entry.level >= 3, JSON.stringify(entry.level));
    } },
    { name: 'CSV: kolona pokrivenosti postoji', fn: () => { const csv = toCSV([sanitizeEntry({ date: '2026-12-01', color: { source: 'foto', grade: 'dobar', coverage: 'djelimicna', cats: ['smeda'] } })], k => k); ok(csv.includes('csv_coverage') && csv.includes('cov_djelimicna'), csv.slice(0, 200)); } },
    { name: 'Nepotpuni odgovori na dodatna pitanja se označavaju', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 7, answers: allNo() }); ok(d.provisional && d.missing.includes('s_fever') && d.missing.includes('s_dehyd'), JSON.stringify(d)); } },
    { name: 'PDF: ispravna struktura', fn: () => { const b = buildPdf([{ jpeg: new Uint8Array([255, 216, 255, 217]), w: 1, h: 1 }]); const s = new TextDecoder().decode(b); ok(s.startsWith('%PDF-1.4') && s.includes('startxref') && s.trim().endsWith('%%EOF'), 'struktura'); } }
  ] }
];

export const allSuites = () => [...suites, ...suites204, ...suites205, ...suites210, ...suites211];
// Testovi mogu biti sinhroni ili asinhroni (migracija nad MemStore-om).
export async function runAll() {
  const out = [];
  for (const s of allSuites()) for (const t of s.tests) {
    const t0 = Date.now();
    try { await t.fn(); out.push({ suite: s.name, kind: s.kind, name: t.name, pass: true, ms: Date.now() - t0 }); }
    catch (e) { out.push({ suite: s.name, kind: s.kind, name: t.name, pass: false, err: String(e.message || e), ms: Date.now() - t0 }); }
  }
  return out;
}
