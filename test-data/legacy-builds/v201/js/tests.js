// Automatski testovi. Rade u pregledniku (Razvojni režim) i u Node-u (tests/run-tests.mjs).
// VAŽNO: ovi testovi provjeravaju TEHNIČKU ispravnost koda na nacrtanim (sintetičkim) slikama
// i dosljednost pravila. To NIJE klinička validacija i ne govori ništa o tačnosti na stvarnim fotografijama.

import { classify, isSus } from './color.js';
import { analyze, globalQuality, autoWhite } from './image.js';
import { scene } from './synth.js';
import { decide, consecutiveDays, EMERGENCY } from './rules.js';
import { sanitizeEntry, migrateV1, parseImport, csvCell, repeatAlerts, stats, addDays, isDate } from './data.js';
import { buildPdf } from './pdf.js';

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
const photo = (cats, grade = 'dobar') => ({ source: 'foto', grade, cats, onlyBrown: cats.length === 1 && cats[0] === 'smeda', sus: cats.some(isSus) });

export const suites = [
  { name: 'Kolorimetrija i klasifikacija (sintetičke slike)', kind: 'algoritam', tests: [
    colTest('Svijetla smeđa', { stool: [150, 100, 55] }, 'smeda'),
    colTest('Srednja smeđa', { stool: [120, 72, 38] }, 'smeda'),
    colTest('Tamnosmeđa', { stool: [70, 42, 24] }, 'smeda'),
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
    { name: 'Neodgovorena hitna pitanja nisu "ne": nema umirujućeg zaključka', fn: () => { const d = decide({ color: photo(['smeda']), bristol: 4, answers: {} }); ok(d.level == null && d.kind === 'fali_hitna', 'nivo ' + d.level + ' ' + d.kind); ok(d.provisional, 'nije preliminarno'); } },
    { name: 'Djelimično odgovorena pitanja: preliminarno', fn: () => { const d = decide({ color: photo(['crna']), answers: { e_bleed: 'ne' } }); ok(d.provisional, 'nije preliminarno'); ok(d.level >= 3, 'nivo ' + d.level); } },
    { name: 'Smeđa, dobar kvalitet, sve "ne", tip 4: neutralan opis (ne "normalno")', fn: () => { const d = decide({ color: photo(['smeda']), bristol: 4, answers: allNo() }); ok(d.level === 0 && d.kind === 'uobicajeno_foto', d.level + ' ' + d.kind); } },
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
    { name: 'CSV: formula nakon razmaka', fn: () => { ok(csvCell('  =1') === "'  =1" && csvCell('\n+1').startsWith('"'), 'formula'); } },
    { name: 'Nepotpuni odgovori na dodatna pitanja se označavaju', fn: () => { const d = decide({ color: { source: 'nema', cats: [] }, bristol: 7, answers: allNo() }); ok(d.provisional && d.missing.includes('s_fever') && d.missing.includes('s_dehyd'), JSON.stringify(d)); } },
    { name: 'PDF: ispravna struktura', fn: () => { const b = buildPdf([{ jpeg: new Uint8Array([255, 216, 255, 217]), w: 1, h: 1 }]); const s = new TextDecoder().decode(b); ok(s.startsWith('%PDF-1.4') && s.includes('startxref') && s.trim().endsWith('%%EOF'), 'struktura'); } }
  ] }
];

export function runAll() {
  const out = [];
  for (const s of suites) for (const t of s.tests) {
    const t0 = Date.now();
    try { t.fn(); out.push({ suite: s.name, kind: s.kind, name: t.name, pass: true, ms: Date.now() - t0 }); }
    catch (e) { out.push({ suite: s.name, kind: s.kind, name: t.name, pass: false, err: String(e.message || e), ms: Date.now() - t0 }); }
  }
  return out;
}
