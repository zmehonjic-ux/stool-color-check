// Ponovljivi testni sistem kolorimetrije za "Provjera stolice" (verzija 2 alata, za poređenje 2.0.1 i 2.0.2).
// Upotreba: node colorimetry2.mjs <folder_aplikacije> <izlazni_folder> [--quick]
// Izmjene u odnosu na verziju 1 alata (vidi QA izvještaj 2.0.2, odjeljak o metodologiji):
//  - "istina" scene (truth_sus) ne zavisi samo od ref_cat: uključuje i mrlju (E6b, E9) i pjegavu mješavinu (E8b);
//  - svaka metrika ima eksplicitan brojilac i imenilac;
//  - mjeri se i ishod od početka do kraja: rules.decide() sa svim odgovorima "ne" i Bristol 4;
//  - simulira se potvrda područja ("da" za sva područja) i bez potvrde;
//  - E1 provjerava i ±5 RGB i nasumični šum, da provjera ne bi bila kružna (2.0.2 koristi ±3 RGB);
//  - ΔE00 (CIEDE2000) između izmjerene i stvarne boje (eksperimentalno, samo opis).
// Učitava js/color.js i js/image.js iz zadatog foldera (bez izmjena) i pokreće 11 eksperimenata.
// Sve je determinističko (fiksni seed). Rezultati su TEHNIČKI (sintetički) i NISU dokaz kliničke tačnosti.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL, fileURLToPath } from 'node:url';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { render, geometry, cctGains, rng, gauss, toLin, fromLin } from '../../test-data/generator/scene.mjs';
import { de2000, labOf, selfCheck } from './de2000.mjs';
import crypto from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Sintetički prototipi boja (ime je samo oznaka nijanse, ne dijagnoza).
export const PROTOS = [
  ['smeda_srednja', [120, 72, 38]], ['smeda_tamna', [70, 42, 24]], ['smeda_svijetla', [165, 115, 65]],
  ['narandzasto_smeda', [170, 95, 35]], ['crvenkasto_smeda', [140, 55, 35]], ['crna', [28, 24, 22]],
  ['tamnocrvena_bordo', [95, 18, 22]], ['crvena_svjeza', [190, 30, 35]], ['blijeda_glinasta', [205, 190, 160]],
  ['zuta', [200, 160, 40]], ['zelena', [70, 110, 40]], ['tamnozelena', [40, 60, 25]]
];
export const CCTS = [2200, 2700, 3000, 3500, 4000, 5000, 6500, 7500, 9000];

async function loadApp(root) {
  const C = await import(pathToFileURL(path.join(root, 'js/color.js')).href);
  const I = await import(pathToFileURL(path.join(root, 'js/image.js')).href);
  const RU = await import(pathToFileURL(path.join(root, 'js/rules.js')).href);
  return { C, I, RU };
}

// ---------------- Scenski posao (izvršava se u workeru) ----------------
function regionAt(g, p, rr) { return { id: 1, x: p.x, y: p.y, r: rr || g.regionR }; }
function jpegRoundtrip(img, q, sub) {
  const raw = Buffer.alloc(img.width * img.height * 3);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j += 3) { raw[j] = img.data[i]; raw[j + 1] = img.data[i + 1]; raw[j + 2] = img.data[i + 2]; }
  const out = execFileSync('python3', ['-I', path.join(HERE, 'jpeg_rt.py'), String(img.width), String(img.height), String(q), sub], { input: raw, maxBuffer: 1 << 26 });
  for (let i = 0, j = 0; i < img.data.length; i += 4, j += 3) { img.data[i] = out[j]; img.data[i + 1] = out[j + 1]; img.data[i + 2] = out[j + 2]; }
}

function runScene(app, job) {
  const { C, I } = app;
  const { img, g } = render(job.o);
  if (job.jpeg) jpegRoundtrip(img, job.jpeg, job.sub || '4:2:0');
  let regions;
  if (job.points) regions = job.points.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: job.rr || g.regionR }));
  else regions = [regionAt(g, job.at === 'patch' ? g.patchPoint : job.at === 'white' ? g.whitePoint : job.at === 'bg' ? { x: 20, y: 20 } : g.stoolPoint, job.rr)];
  // Simulacija potvrde: korisnik za svako područje kaže "da, stolica" (2.0.1 ovo polje ignoriše).
  regions = regions.map(x => ({ ...x, stool: 'da' }));
  // Koliki dio kruga stvarno pokriva mrlja (blob), da se razdvoji promašaj uzorkovanja od promašaja mjerenja.
  let patchInRegionMax = null;
  if (job.o.patch && job.o.patchMode === 'blob' && (job.o.patchShare || 0) > 0) {
    patchInRegionMax = 0;
    for (const rg of regions) {
      let n = 0, pn = 0;
      for (let y = Math.floor(rg.y - rg.r); y <= rg.y + rg.r; y++) for (let x = Math.floor(rg.x - rg.r); x <= rg.x + rg.r; x++) {
        if ((x - rg.x) ** 2 + (y - rg.y) ** 2 > rg.r * rg.r || x < 0 || y < 0 || x >= g.W || y >= g.H) continue;
        const k = y * g.W + x; if (!g.stool[k]) continue; n++;
        const dx = (x - g.patchPoint.x) / (g.r * 1.2), dy = (y - g.patchPoint.y) / (g.r * 0.8);
        if (dx * dx + dy * dy <= job.o.patchShare * 4) pn++;
      }
      if (n) patchInRegionMax = Math.max(patchInRegionMax, pn / n);
    }
  }
  let reference = null;
  if (job.wb === 'manual') reference = { x: g.whitePoint.x, y: g.whitePoint.y, r: 12, kind: 'bijela' };
  if (job.refOverride) { // simulirana greška balansa bijele: pomjereni referentni piksel
    const k = (g.whitePoint.y * g.W + g.whitePoint.x) * 4;
    const R = 12;
    for (let y = g.whitePoint.y - R; y <= g.whitePoint.y + R; y++) for (let x = g.whitePoint.x - R; x <= g.whitePoint.x + R; x++) {
      const i = (y * g.W + x) * 4; for (let c = 0; c < 3; c++) img.data[i + c] = Math.max(0, Math.min(255, fromLin(toLin(img.data[i + c]) * job.refOverride[c])));
    }
    reference = { x: g.whitePoint.x, y: g.whitePoint.y, r: 12, kind: 'bijela' };
  }
  const t0 = performance.now();
  const a = I.analyze(img, { regions, reference });
  const ms = performance.now() - t0;
  // "bez korekcije": klasifikacija sirove medijane regiona bez balansa bijele (samo za poređenje)
  let rawCat = null;
  if (job.rawToo) {
    const px = I.regionPixels(img, regions[0]);
    const med = [0, 1, 2].map(c => { const s = Float64Array.from(px.map(p => p[c])).sort(); return s[s.length >> 1]; });
    rawCat = C.classify(...med);
  }
  const m0 = a.regions[0] || {};
  // Od početka do kraja: pravila sa svim odgovorima "ne" i Bristol 4 (kao korisnik bez simptoma).
  const e2e = sm => {
    const cats = sm.grade === 'nedovoljan' ? [] : sm.cats;
    const color = { source: 'foto', grade: sm.grade, coverage: sm.coverage, confirmed: sm.confirmed, marked: sm.total - (sm.excluded || 0), unconfirmed: sm.unconfirmed, excluded: sm.excluded, excludedSus: sm.excludedSus || [], cats, mainCats: sm.mainCats, onlyBrown: sm.onlyBrown, sus: sm.sus };
    const answers = {}; for (const k of app.RU.EMERGENCY) answers[k] = 'ne'; for (const k of app.RU.contextQuestions(cats, 4)) answers[k] = 'ne';
    const d = app.RU.decide({ age: 'odrasla', color, bristol: 4, answers, ext: {} });
    return { level: d.level, kind: d.kind };
  };
  const sumC = a.summary;
  const sumU = a.photoGrade ? I.summarize(a.regions.map(m => ({ ...m, stool: null })), a.photoGrade) : a.summary;
  const eC = e2e(sumC), eU = e2e(sumU);
  const trueRGB = job.trueRGB || job.o.stool;
  const de = m0.corr && trueRGB ? de2000(labOf(...trueRGB), labOf(...m0.corr)) : null;
  return {
    e2e_potvrdjeno_level: eC.level ?? 'null', e2e_potvrdjeno_kind: eC.kind, e2e_nepotvrdjeno_level: eU.level ?? 'null', e2e_nepotvrdjeno_kind: eU.kind,
    pokrivenost_potvrdjeno: sumC.coverage || '', pokrivenost_nepotvrdjeno: sumU.coverage || '',
    mrlja_u_krugu_max: patchInRegionMax == null ? '' : +patchInRegionMax.toFixed(3),
    r1_noise: m0.noise ? +m0.noise.sigma.toFixed(2) : '', r1_borderline: !!m0.borderline, r1_candidates: (m0.candidates || []).join('|'),
    de00_mjereno_vs_stvarno: de == null ? '' : +de.toFixed(2),
    grade: a.grade, notes: a.notes.join('|'), wbSource: a.wb.source, cast: +a.wb.cast.toFixed(3),
    r1_ok: !!m0.ok, r1_cat: m0.cat || '', r1_grade: m0.grade || '', r1_reasons: (m0.reasons || []).join('|'),
    r1_minors: (m0.minors || []).map(x => x.cat + ':' + x.share.toFixed(2)).join('|'),
    r1_corr: m0.corr ? m0.corr.map(v => Math.round(v)).join(' ') : '',
    sum_cats: a.summary.cats.join('|'), sum_sus: a.summary.sus, sum_onlyBrown: a.summary.onlyBrown, sum_grade: a.summary.grade,
    sum_conflict: a.summary.conflict, usable: a.summary.usable, total: a.summary.total, raw_cat: rawCat, ms: +ms.toFixed(1)
  };
}

if (!isMainThread) {
  const app = await loadApp(workerData.root);
  parentPort.on('message', jobs => {
    const out = [];
    for (const j of jobs) { try { out.push({ ...j.meta, ...runScene(app, j) }); } catch (e) { out.push({ ...j.meta, error: String(e.message || e) }); } }
    parentPort.postMessage(out);
  });
} else {
  const [root, outDir] = process.argv.slice(2);
  const QUICK = process.argv.includes('--quick');
  if (!root || !outDir) { console.error('node colorimetry.mjs <app> <out>'); process.exit(2); }
  fs.mkdirSync(outDir, { recursive: true });
  const app = await loadApp(root);
  const { C } = app;
  const sus = k => C.isSus(k);
  const t0 = Date.now();
  const writeCSV = (name, rows) => {
    if (!rows.length) return;
    const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
    const esc = v => { v = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    fs.writeFileSync(path.join(outDir, name), cols.join(',') + '\n' + rows.map(r => cols.map(c => esc(r[c])).join(',')).join('\n') + '\n');
  };
  const summary = { app: root, started: new Date().toISOString(), quick: QUICK, experiments: {} };

  // ========== E1: mapa kategorija i granica (HSV mreža) ==========
  {
    const rows = []; const r = rng(101);
    const HS = QUICK ? 6 : 2, ST = 0.05;
    let n = 0, unstable = 0, susFlip = 0;
    for (let h = 0; h < 360; h += HS) for (let s = 0; s <= 1.0001; s += ST) for (let v = 0.05; v <= 1.0001; v += ST) {
      const rgb = C.hsvToRgb(h, s, v).map(Math.round), cat = C.classify(...rgb);
      // 26 susjeda u RGB kocki na ±3
      let ch = 0, sf = 0;
      for (const dr of [-3, 0, 3]) for (const dg of [-3, 0, 3]) for (const db of [-3, 0, 3]) {
        if (!dr && !dg && !db) continue;
        const q = [rgb[0] + dr, rgb[1] + dg, rgb[2] + db].map(x => Math.max(0, Math.min(255, x)));
        const k = C.classify(...q); if (k !== cat) { ch++; if (sus(k) !== sus(cat)) sf++; }
      }
      const rob = C.classifyRobust(rgb);
      // Nezavisne provjere (nisu iste kao provjera u 2.0.2): ±5 RGB (26 susjeda) i 20 nasumičnih Gaussovih pomaka σ=3.
      let ch5 = 0, sf5 = 0, chg = 0, sfg = 0;
      for (const dr of [-5, 0, 5]) for (const dg of [-5, 0, 5]) for (const db of [-5, 0, 5]) {
        if (!dr && !dg && !db) continue;
        const k = C.classify(...[rgb[0] + dr, rgb[1] + dg, rgb[2] + db].map(x => Math.max(0, Math.min(255, x)))); if (k !== cat) { ch5++; if (sus(k) !== sus(cat)) sf5++; }
      }
      for (let i = 0; i < 20; i++) { const k = C.classify(...rgb.map(x => Math.max(0, Math.min(255, Math.round(x + gauss(r) * 3))))); if (k !== cat) { chg++; if (sus(k) !== sus(cat)) sfg++; } }
      rows.push({ h, s: +s.toFixed(2), v: +v.toFixed(2), r: rgb[0], g: rgb[1], b: rgb[2], cat, sus: sus(cat), flip26: +(ch / 26).toFixed(3), susflip26: +(sf / 26).toFixed(3),
        flip26_5: +(ch5 / 26).toFixed(3), susflip26_5: +(sf5 / 26).toFixed(3), flip_g3: +(chg / 20).toFixed(3), susflip_g3: +(sfg / 20).toFixed(3), app_borderline: rob.borderline, app_candidates: rob.candidates.join('|') });
      n++; if (ch) unstable++; if (sf) susFlip++;
    }
    writeCSV('E1_hsv_mreza.csv', rows);
    const catCount = {}; for (const x of rows) catCount[x.cat] = (catCount[x.cat] || 0) + 1;
    // Da li app-ova provjera granice (classifyRobust) hvata tačke koje su stvarno nestabilne na ±3 RGB?
    const realUnst = rows.filter(x => x.flip26 > 0), caught = realUnst.filter(x => x.app_borderline).length;
    const realSus = rows.filter(x => x.susflip26 > 0), caughtSus = realSus.filter(x => x.app_borderline).length;
    const frac = (sub, pred) => ({ brojilac: sub.filter(pred).length, imenilac: sub.length, pct: sub.length ? +(100 * sub.filter(pred).length / sub.length).toFixed(1) : null });
    const isB = x => x.app_borderline;
    const darkBrown = rows.filter(x => x.h >= 17 && x.h < 42 && x.v >= 0.16 && x.v <= 0.42 && x.s >= 0.22);
    summary.experiments.E1 = { uzoraka: n, nestabilnih_pct: +(100 * unstable / n).toFixed(2), sa_promjenom_krv_nekrv_pct: +(100 * susFlip / n).toFixed(2), kategorije: catCount,
      app_borderline_hvata_nestabilne_pct: +(100 * caught / Math.max(1, realUnst.length)).toFixed(1), app_borderline_hvata_krv_flip_pct: +(100 * caughtSus / Math.max(1, realSus.length)).toFixed(1),
      metrike: {
        oznaceno_granicno_od_svih: frac(rows, isB),
        hvata_nestabilne_pm3: frac(realUnst, isB), hvata_krv_flip_pm3: frac(realSus, isB),
        hvata_nestabilne_pm5: frac(rows.filter(x => x.flip26_5 > 0), isB), hvata_krv_flip_pm5: frac(rows.filter(x => x.susflip26_5 > 0), isB),
        hvata_nestabilne_gauss3: frac(rows.filter(x => x.flip_g3 > 0), isB), hvata_krv_flip_gauss3: frac(rows.filter(x => x.susflip_g3 > 0), isB),
        stabilne_pm5_a_oznacene: frac(rows.filter(x => x.flip26_5 === 0), isB),
        tamnosmeda_oblast_oznacena: frac(darkBrown, isB), tamnosmeda_oblast_nestabilna_pm3: frac(darkBrown, x => x.flip26 > 0),
        tamnosmeda_nestabilne_pm3_neoznacene: frac(darkBrown.filter(x => x.flip26 > 0), x => !x.app_borderline),
        nekrv_tacke_sa_krv_kandidatom: frac(rows.filter(x => !x.sus), x => x.app_candidates.split('|').some(sus))
      } };
    console.log('E1', summary.experiments.E1);
  }

  // ========== E2: stabilnost na male promjene RGB (nasumični uzorci) ==========
  {
    const r = rng(202); const rows = []; const N = QUICK ? 2000 : 20000; const SIG = [1, 2, 5, 10];
    const agg = {};
    for (let i = 0; i < N; i++) {
      // uzorkovanje u "stolica-vjerovatnom" dijelu prostora + dio cijele kocke
      let rgb;
      if (i % 4 === 0) rgb = [r() * 255, r() * 255, r() * 255];
      else { const p = PROTOS[(r() * PROTOS.length) | 0][1]; rgb = p.map(v => v + gauss(r) * 30); }
      rgb = rgb.map(v => Math.round(Math.max(0, Math.min(255, v))));
      const cat = C.classify(...rgb); const row = { i, r: rgb[0], g: rgb[1], b: rgb[2], cat };
      for (const sg of SIG) {
        let ch = 0, sf = 0, toNon = 0;
        for (let k = 0; k < 20; k++) {
          const q = rgb.map(v => Math.max(0, Math.min(255, Math.round(v + gauss(r) * sg))));
          const c2 = C.classify(...q); if (c2 !== cat) { ch++; if (sus(c2) !== sus(cat)) { sf++; if (sus(cat)) toNon++; } }
        }
        row['flip_s' + sg] = ch / 20; row['susflip_s' + sg] = sf / 20;
        const a = agg[cat + '|' + sg] ||= { cat, sigma: sg, uzoraka: 0, sum: 0, susSum: 0, toNonSum: 0 };
        a.uzoraka++; a.sum += ch / 20; a.susSum += sf / 20; a.toNonSum += toNon / 20;
      }
      rows.push(row);
    }
    writeCSV('E2_rgb_jitter_uzorci.csv', rows);
    const ag = Object.values(agg).map(a => ({ kategorija: a.cat, sigma_rgb: a.sigma, uzoraka: a.uzoraka, promjena_kategorije_pct: +(100 * a.sum / a.uzoraka).toFixed(2), promjena_krv_nekrv_pct: +(100 * a.susSum / a.uzoraka).toFixed(2), krv_u_nekrv_pct: +(100 * a.toNonSum / a.uzoraka).toFixed(2) }));
    ag.sort((x, y) => x.kategorija.localeCompare(y.kategorija) || x.sigma_rgb - y.sigma_rgb);
    writeCSV('E2_rgb_jitter_zbirno.csv', ag);
    summary.experiments.E2 = { uzoraka: N, perturbacija: N * SIG.length * 20 };
    console.log('E2 done');
  }

  // ========== Referentne kategorije prototipa ==========
  const REF = Object.fromEntries(PROTOS.map(([n, c]) => [n, C.classify(...c)]));
  summary.prototipi = PROTOS.map(([n, c]) => ({ naziv: n, rgb: c, kategorija_aplikacije: REF[n], robust: C.classifyRobust(c) }));

  // ========== Scenski poslovi ==========
  const jobs = [];
  const add = (exp, meta, o, extra = {}) => jobs.push({ meta: { exp, ...meta }, o, ...extra });
  const seeds = n => Array.from({ length: QUICK ? Math.min(n, 2) : n }, (_, i) => i + 1);

  // E3 osvjetljenje (CCT) × WB način
  for (const [pn, pc] of PROTOS) for (const T of CCTS) for (const wb of ['auto', 'manual']) for (const sd of seeds(5))
    add('E3', { proto: pn, ref_cat: REF[pn], cct: T, wb, seed: sd }, { stool: pc, gains: cctGains(T), seed: sd * 7919 + T }, { wb, rawToo: true });
  // E3b ekspozicija (tamno/svijetlo) pri neutralnom svjetlu
  for (const [pn, pc] of PROTOS) for (const ex of [0.15, 0.25, 0.4, 0.6, 0.8, 1, 1.2, 1.5, 2]) for (const sd of seeds(3))
    add('E3b', { proto: pn, ref_cat: REF[pn], exposure: ex, seed: sd }, { stool: pc, exposure: ex, seed: sd * 31 + 5 });

  // E4 greška balansa bijele: referenca koju korisnik označi nije neutralna (npr. bež pločica, sjenka, obojen papir)
  const dirs = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]]; // (crveno-plavo, zeleno-magenta) osi
  for (const [pn, pc] of PROTOS) for (const [di, [u, w]] of dirs.entries()) for (const mag of [0.05, 0.1, 0.2, 0.35]) for (const sd of seeds(2)) {
    const gerr = [1 + u * mag, 1 - w * mag * 0.5, 1 - u * mag].map(x => Math.max(0.2, x));
    add('E4', { proto: pn, ref_cat: REF[pn], smjer: di, ugao: Math.round(Math.atan2(w, u) * 180 / Math.PI), jacina: mag, seed: sd }, { stool: pc, seed: sd * 101 + di }, { refOverride: gerr });
  }

  // E5 digitalni šum
  for (const [pn, pc] of PROTOS) for (const ns of [0, 3, 6, 10, 15, 20, 30, 45]) for (const sd of seeds(8))
    add('E5', { proto: pn, ref_cat: REF[pn], sigma: ns, seed: sd }, { stool: pc, noise: ns, seed: sd * 13 + ns });
  // E5b šum + slabo svjetlo (realističnije: tamna slika ima više šuma)
  for (const [pn, pc] of PROTOS) for (const ns of [5, 15, 30]) for (const sd of seeds(4))
    add('E5b', { proto: pn, ref_cat: REF[pn], sigma: ns, exposure: 0.35, seed: sd }, { stool: pc, noise: ns, exposure: 0.35, seed: sd * 17 + ns });

  // E6 JPEG kompresija (Pillow, 4:2:0 i 4:4:4)
  for (const [pn, pc] of PROTOS) for (const q of [5, 10, 20, 35, 50, 70, 90]) for (const sub of ['4:2:0', '4:4:4']) for (const sd of seeds(2))
    add('E6', { proto: pn, ref_cat: REF[pn], kvalitet: q, subsampling: sub, seed: sd }, { stool: pc, seed: sd * 3 + q }, { jpeg: q, sub });
  // E6b JPEG + crvena mrlja (da li kompresija "razmaže" mali crveni detalj)
  for (const q of [5, 10, 20, 35, 50, 70, 90]) for (const share of [0.1, 0.2, 0.35]) for (const sd of seeds(3))
    add('E6b', { proto: 'smeda+crvena_mrlja', ref_cat: 'smeda', kvalitet: q, udio_mrlje: share, seed: sd }, { stool: [120, 72, 38], patch: [190, 30, 35], patchShare: share, patchMode: 'blob', seed: sd * 5 + q }, { jpeg: q, sub: '4:2:0', at: 'patch' });

  // E7 sjenke i odsjaji
  for (const [pn, pc] of PROTOS) for (const sh of [0, 0.2, 0.4, 0.6, 0.8]) for (const gl of [0, 0.3, 0.5, 0.7, 0.9]) for (const sd of seeds(2))
    add('E7', { proto: pn, ref_cat: REF[pn], sjenka: sh, odsjaj: gl, seed: sd }, { stool: pc, shadow: sh, glare: gl, seed: sd * 11 + Math.round(sh * 10) + Math.round(gl * 100) });

  // E8 mješavine nijansi: (a) prosječna boja (homogena mješavina), (b) prostorna (pjegava) mješavina
  const pairs = [];
  for (let i = 0; i < PROTOS.length; i++) for (let j = i + 1; j < PROTOS.length; j++) pairs.push([PROTOS[i], PROTOS[j]]);
  for (const [[an, ac], [bn, bc]] of pairs) for (let t = 0; t <= 1.0001; t += 0.1) {
    const tt = +t.toFixed(1);
    const mix = ac.map((v, c) => fromLin(toLin(v) * (1 - tt) + toLin(bc[c]) * tt));
    add('E8a', { a: an, b: bn, udio_b: tt, ref_a: REF[an], ref_b: REF[bn], mix_rgb: mix.map(Math.round).join(' '), mix_cat_px: C.classify(...mix) }, { stool: mix, seed: 1 + Math.round(tt * 10) }, { trueRGB: mix });
    add('E8b', { a: an, b: bn, udio_b: tt, ref_a: REF[an], ref_b: REF[bn] }, { stool: ac, patch: bc, patchShare: tt, patchMode: 'speckle', seed: 1 + Math.round(tt * 10) });
  }

  // E9 pouzdanost višestrukog uzorkovanja: smeđa stolica s crvenom mrljom različite veličine; k nasumičnih tačaka na stolici
  {
    const g = geometry(); const r = rng(909);
    for (const share of [0, 0.05, 0.1, 0.2, 0.35]) for (const k of [1, 2, 3, 5]) for (let rep = 0; rep < (QUICK ? 3 : 25); rep++) {
      const pts = Array.from({ length: k }, () => { const p = g.line[(r() * g.line.length) | 0]; return { x: Math.round(p[0] + gauss(r) * 4), y: Math.round(p[1] + gauss(r) * 4) }; });
      add('E9', { scenarij: 'smeda+crvena_mrlja', udio_mrlje: share, tacaka: k, rep }, { stool: [120, 72, 38], patch: [190, 30, 35], patchShare: share, patchMode: 'blob', seed: rep + 1 }, { points: pts });
    }
    // jednobojni prototipi: da li se više tačaka međusobno slaže
    for (const [pn, pc] of PROTOS) for (const k of [1, 3, 5]) for (let rep = 0; rep < (QUICK ? 2 : 10); rep++) {
      const pts = Array.from({ length: k }, () => { const p = g.line[(r() * g.line.length) | 0]; return { x: Math.round(p[0] + gauss(r) * 6), y: Math.round(p[1] + gauss(r) * 6) }; });
      add('E9b', { proto: pn, ref_cat: REF[pn], tacaka: k, rep }, { stool: pc, seed: rep + 3, gains: cctGains([2700, 4000, 6500][rep % 3]) }, { points: pts });
    }
  }

  // E10 nedovoljan kvalitet: zamućenje, (pre)tamno, preeksponirano, region van stolice, premali region
  for (const [pn, pc] of PROTOS) {
    for (const bl of [0, 2, 4, 8, 14]) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'zamucenje', nivo: bl }, { stool: pc, blur: bl, seed: 4 + bl });
    for (const ex of [0.05, 0.1, 0.15, 0.2]) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'tamno', nivo: ex }, { stool: pc, exposure: ex, seed: 5 });
    for (const ex of [1.8, 2.5, 3.5, 5]) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'preeksponirano', nivo: ex }, { stool: pc, exposure: ex, seed: 6 });
    for (const at of ['white', 'bg']) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'region_van_stolice', nivo: at }, { stool: pc, seed: 7 }, { at });
    for (const rr of [2, 3, 5, 8]) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'mali_region', nivo: rr }, { stool: pc, seed: 8 }, { rr });
    for (const ns of [60, 90]) add('E10', { proto: pn, ref_cat: REF[pn], uslov: 'ekstremni_sum', nivo: ns }, { stool: pc, noise: ns, seed: 9 });
  }

  console.log('scenskih poslova:', jobs.length);
  // Otisak skupa uzoraka: isti za obje verzije ako su uzorci i seed vrijednosti identični.
  summary.otisak_uzoraka_sha256 = crypto.createHash('sha256').update(JSON.stringify(jobs.map(j => [j.meta, j.o, j.points || null, j.jpeg || null, j.refOverride || null, j.at || null, j.rr || null, j.wb || null]))).digest('hex');
  summary.ciede2000_provjera = selfCheck();
  const NW = Math.max(1, Math.min(os.cpus().length, 4));
  const chunks = Array.from({ length: NW }, () => []); jobs.forEach((j, i) => chunks[i % NW].push(j));
  const results = (await Promise.all(chunks.map(ch => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { root } });
    w.once('message', out => { w.terminate(); res(out); }); w.once('error', rej); w.postMessage(ch);
  })))).flat();
  const byExp = {}; for (const r of results) (byExp[r.exp] ||= []).push(r);
  for (const [e, rows] of Object.entries(byExp)) writeCSV(`${e}_scene.csv`, rows);

  // ---- metrike po sceni ----
  const metric = rows => {
    const n = rows.length; if (!n) return {};
    const agree = rows.filter(r => r.r1_cat === r.ref_cat).length;
    const refSus = rows.filter(r => sus(r.ref_cat));
    const miss = refSus.filter(r => !r.sum_sus).length, missConf = refSus.filter(r => !r.sum_sus && r.sum_grade === 'dobar').length;
    const nonSus = rows.filter(r => !sus(r.ref_cat));
    const fa = nonSus.filter(r => r.sum_sus).length;
    const g = k => rows.filter(r => r.sum_grade === k).length;
    const falseReassure = refSus.filter(r => r.sum_onlyBrown && r.sum_grade !== 'nedovoljan').length;
    return { n, slaganje_sa_ref_pct: +(100 * agree / n).toFixed(1), krv_propustena_pct: refSus.length ? +(100 * miss / refSus.length).toFixed(1) : null,
      krv_propustena_uz_dobar_kvalitet_pct: refSus.length ? +(100 * missConf / refSus.length).toFixed(1) : null,
      lazna_sigurnost_samo_smeda_pct: refSus.length ? +(100 * falseReassure / refSus.length).toFixed(1) : null,
      lazni_alarm_krv_pct: nonSus.length ? +(100 * fa / nonSus.length).toFixed(1) : null,
      dobar_pct: +(100 * g('dobar') / n).toFixed(1), ogranicen_pct: +(100 * g('ogranicen') / n).toFixed(1), nedovoljan_pct: +(100 * g('nedovoljan') / n).toFixed(1) };
  };
  const groupBy = (rows, keys) => { const m = new Map(); for (const r of rows) { const k = keys.map(x => r[x]).join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.entries()].map(([k, rs]) => ({ ...Object.fromEntries(keys.map((x, i) => [x, rs[0][x]])), ...metric(rs) })); };
  const T = {};
  T.E3_po_cct_wb = groupBy(byExp.E3 || [], ['wb', 'cct']);
  T.E3_po_proto_cct = groupBy(byExp.E3 || [], ['proto', 'wb', 'cct']);
  T.E3_bez_korekcije = (() => { const m = new Map(); for (const r of byExp.E3 || []) { if (r.wb !== 'auto') continue; const k = r.cct; const a = m.get(k) || { cct: k, n: 0, ok: 0, krvProp: 0, krvN: 0 }; a.n++; if (r.raw_cat === r.ref_cat) a.ok++; if (sus(r.ref_cat)) { a.krvN++; if (!sus(r.raw_cat)) a.krvProp++; } m.set(k, a); } return [...m.values()].map(a => ({ cct: a.cct, n: a.n, slaganje_bez_korekcije_pct: +(100 * a.ok / a.n).toFixed(1), krv_propustena_bez_korekcije_pct: +(100 * a.krvProp / Math.max(1, a.krvN)).toFixed(1) })); })();
  T.E3b_ekspozicija = groupBy(byExp.E3b || [], ['exposure']);
  T.E4_wb_greska = groupBy(byExp.E4 || [], ['jacina', 'ugao']);
  T.E4_wb_greska_proto = groupBy(byExp.E4 || [], ['proto', 'jacina']);
  T.E5_sum = groupBy(byExp.E5 || [], ['sigma']);
  T.E5b_sum_tamno = groupBy(byExp.E5b || [], ['sigma']);
  T.E6_jpeg = groupBy(byExp.E6 || [], ['subsampling', 'kvalitet']);
  T.E6b_jpeg_mrlja = (byExp.E6b || []).length ? (() => { const m = new Map(); for (const r of byExp.E6b) { const k = r.kvalitet + '|' + r.udio_mrlje; const a = m.get(k) || { kvalitet: r.kvalitet, udio_mrlje: r.udio_mrlje, n: 0, krv_prijavljena: 0 }; a.n++; if (r.sum_sus) a.krv_prijavljena++; m.set(k, a); } return [...m.values()].map(a => ({ ...a, krv_prijavljena_pct: +(100 * a.krv_prijavljena / a.n).toFixed(1) })); })() : [];
  T.E7_sjenka_odsjaj = groupBy(byExp.E7 || [], ['sjenka', 'odsjaj']);
  T.E8a_homogena = (byExp.E8a || []).map(r => ({ a: r.a, b: r.b, udio_b: r.udio_b, ref_a: r.ref_a, ref_b: r.ref_b, mix_cat_px: r.mix_cat_px, scena_cat: r.r1_cat, krv: r.sum_sus, kvalitet: r.sum_grade }));
  T.E8b_pjegava = (byExp.E8b || []).map(r => ({ a: r.a, b: r.b, udio_b: r.udio_b, ref_a: r.ref_a, ref_b: r.ref_b, scena_cat: r.r1_cat, kategorije: r.sum_cats, krv: r.sum_sus, primjese: r.r1_minors, razlozi: r.r1_reasons, kvalitet: r.sum_grade }));
  T.E9_mrlja = (() => { const m = new Map(); for (const r of byExp.E9 || []) { const k = r.udio_mrlje + '|' + r.tacaka; const a = m.get(k) || { udio_mrlje: r.udio_mrlje, tacaka: r.tacaka, n: 0, krv: 0, konflikt: 0, upotrebljivo: 0 }; a.n++; if (r.sum_sus) a.krv++; if (r.sum_conflict) a.konflikt++; a.upotrebljivo += r.usable / r.total; m.set(k, a); } return [...m.values()].map(a => ({ udio_mrlje: a.udio_mrlje, tacaka: a.tacaka, n: a.n, krv_prijavljena_pct: +(100 * a.krv / a.n).toFixed(1), konflikt_pct: +(100 * a.konflikt / a.n).toFixed(1), upotrebljivih_regiona_pct: +(100 * a.upotrebljivo / a.n).toFixed(1) })); })();
  T.E9b_slaganje = groupBy((byExp.E9b || []).map(r => ({ ...r, ref_cat: r.ref_cat })), ['tacaka']).map(x => ({ ...x, konflikt_pct: +(100 * (byExp.E9b.filter(r => r.tacaka === x.tacaka && r.sum_conflict).length) / x.n).toFixed(1) }));
  T.E10_kvalitet = groupBy(byExp.E10 || [], ['uslov', 'nivo']);
  T.prototipi_ukupno = groupBy(results.filter(r => r.ref_cat && r.proto), ['proto']);
  // ================= Metodologija 2: istina scene i eksplicitni imenioci =================
  const truth = r => {
    if (r.exp === 'E8a') return null;                                   // homogena mješavina: nema jednoznačne istine
    if (r.exp === 'E10' && r.uslov === 'region_van_stolice') return null; // krug nije na stolici
    if (r.exp === 'E6b' || r.exp === 'E9') return r.udio_mrlje > 0;     // crvena mrlja postoji na slici
    if (r.exp === 'E8b') return (sus(r.ref_a) && r.udio_b < 1) || (sus(r.ref_b) && r.udio_b > 0);
    if (r.ref_cat) return sus(r.ref_cat);
    return null;
  };
  for (const r of results) { const t = truth(r); r.istina_krv = t == null ? '' : t; }
  const lv0 = v => v === 0 || v === '0';
  const K = (rows, den, num) => { const d = rows.filter(den), k = d.filter(num).length; return { k, n: d.length, pct: d.length ? +(100 * k / d.length).toFixed(1) : null }; };
  const M = rows => {
    const T1 = r => r.istina_krv === true, F1 = r => r.istina_krv === false;
    const out = { n_scena: rows.length };
    const put = (name, o) => { out[name + '_k'] = o.k; out[name + '_n'] = o.n; out[name + '_pct'] = o.pct; };
    put('opis_propustio_krv', K(rows, T1, r => !r.sum_sus));
    put('opis_propustio_krv_uz_dobar', K(rows, T1, r => !r.sum_sus && r.sum_grade === 'dobar'));
    put('lazna_sigurnost_potvrdjeno', K(rows, T1, r => lv0(r.e2e_potvrdjeno_level)));
    put('lazna_sigurnost_nepotvrdjeno', K(rows, T1, r => lv0(r.e2e_nepotvrdjeno_level)));
    put('stara_metrika_samo_ref_cat', K(rows, r => r.ref_cat && sus(r.ref_cat), r => r.sum_onlyBrown && r.sum_grade !== 'nedovoljan'));
    put('lazni_alarm_krv', K(rows, F1, r => r.sum_sus));
    put('nekrv_nivo0_potvrdjeno', K(rows, F1, r => lv0(r.e2e_potvrdjeno_level)));
    put('kvalitet_dobar', K(rows, () => true, r => r.sum_grade === 'dobar'));
    put('kvalitet_nedovoljan', K(rows, () => true, r => r.sum_grade === 'nedovoljan'));
    return out;
  };
  const groupM = (rows, keys) => { const m = new Map(); for (const r of rows) { const k = keys.map(x => r[x]).join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.values()].map(rs => ({ ...Object.fromEntries(keys.map(x => [x, rs[0][x]])), ...M(rs) })); };
  const withTruth = results.filter(r => r.istina_krv !== '');
  T.M_glavno_po_eksperimentu = [...groupM(withTruth, ['exp']), { exp: 'UKUPNO (sve scene sa definisanom istinom)', ...M(withTruth) }];
  T.M_iskljuceno_iz_imenilaca = groupBy(results.filter(r => r.istina_krv === ''), ['exp']).map(x => ({ exp: x.exp, n: x.n, razlog: x.exp === 'E8a' ? 'homogena mješavina: nema jednoznačne istine' : 'krug namjerno van stolice' }));
  T.M_E9_mrlja = groupM(byExp.E9 || [], ['udio_mrlje', 'tacaka']).map(x => ({ ...x, ...(() => { const rs = (byExp.E9 || []).filter(r => r.udio_mrlje === x.udio_mrlje && r.tacaka === x.tacaka); const pc = K(rs, () => true, r => r.pokrivenost_potvrdjeno === 'dovoljna'); return { pokrivenost_dovoljna_k: pc.k, pokrivenost_dovoljna_n: pc.n }; })() }));
  T.M_E9_uzorkovanje = (() => {
    const rs = (byExp.E9 || []).filter(r => r.udio_mrlje > 0), inR = rs.filter(r => r.mrlja_u_krugu_max >= 0.06), outR = rs.filter(r => r.mrlja_u_krugu_max < 0.06);
    return [{ grupa: 'mrlja zauzima >= 6 % bar jednog kruga (aplikacija je mogla da je vidi)', ...M(inR) }, { grupa: 'mrlja zauzima < 6 % svakog kruga (promašaj uzorkovanja)', ...M(outR) }, { grupa: 'sve scene sa mrljom', ...M(rs) }];
  })();
  T.M_E6b_jpeg_mrlja = groupM(byExp.E6b || [], ['kvalitet', 'udio_mrlje']);
  T.M_E8b_pjegava = groupM((byExp.E8b || []).filter(r => r.istina_krv !== ''), ['udio_b']);
  T.M_E5_sum = groupM(byExp.E5 || [], ['sigma']).map(x => ({ ...x, procijenjeni_sum_medijan: (() => { const v = (byExp.E5 || []).filter(r => r.sigma === x.sigma && r.r1_noise !== '').map(r => r.r1_noise).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : ''; })() }));
  T.M_ishodi_nekrv = (() => { const m = {}; for (const r of withTruth.filter(r => r.istina_krv === false)) { const k = `${r.e2e_potvrdjeno_level}|${r.e2e_potvrdjeno_kind}`; m[k] = (m[k] || 0) + 1; } const n = withTruth.filter(r => r.istina_krv === false).length; return Object.entries(m).map(([k, v]) => ({ nivo_i_vrsta: k, broj: v, imenilac: n, pct: +(100 * v / n).toFixed(1) })).sort((a, b) => b.broj - a.broj); })();
  T.M_ishodi_krv = (() => { const m = {}; const rs = withTruth.filter(r => r.istina_krv === true); for (const r of rs) { const k = `${r.e2e_potvrdjeno_level}|${r.e2e_potvrdjeno_kind}`; m[k] = (m[k] || 0) + 1; } return Object.entries(m).map(([k, v]) => ({ nivo_i_vrsta: k, broj: v, imenilac: rs.length, pct: +(100 * v / rs.length).toFixed(1) })).sort((a, b) => b.broj - a.broj); })();
  // ΔE00 (eksperimentalno): koliko je izmjerena (korigovana) boja udaljena od stvarne boje prototipa.
  const q = (arr, p) => { const v = arr.slice().sort((a, b) => a - b); return v.length ? +v[Math.min(v.length - 1, Math.floor(p * v.length))].toFixed(2) : ''; };
  T.D_de00_po_eksperimentu = Object.entries(byExp).filter(([e]) => !['E9', 'E6b', 'E8b'].includes(e)).map(([e, rs]) => {
    const v = rs.filter(r => r.de00_mjereno_vs_stvarno !== '' && r.r1_ok);
    const same = v.filter(r => r.ref_cat && r.r1_cat === r.ref_cat).map(r => r.de00_mjereno_vs_stvarno), diff = v.filter(r => r.ref_cat && r.r1_cat !== r.ref_cat).map(r => r.de00_mjereno_vs_stvarno);
    return { exp: e, n: v.length, de00_medijan: q(v.map(r => r.de00_mjereno_vs_stvarno), 0.5), de00_p90: q(v.map(r => r.de00_mjereno_vs_stvarno), 0.9), medijan_kad_kategorija_ista: q(same, 0.5), n_ista: same.length, medijan_kad_kategorija_druga: q(diff, 0.5), n_druga: diff.length };
  });
  T.D_de00_E3_cct = groupBy(byExp.E3 || [], ['wb', 'cct']).map(x => ({ wb: x.wb, cct: x.cct, de00_medijan: q((byExp.E3 || []).filter(r => r.wb === x.wb && r.cct === x.cct && r.de00_mjereno_vs_stvarno !== '').map(r => r.de00_mjereno_vs_stvarno), 0.5) }));
  T.D_de00_prototipi = PROTOS.map(([an, ac]) => ({ prototip: an, kategorija: REF[an], ...Object.fromEntries(PROTOS.map(([bn, bc]) => [bn, +de2000(labOf(...ac), labOf(...bc)).toFixed(1)])) }));
  for (const [e, rs] of Object.entries(byExp)) writeCSV(`${e}_scene.csv`, rs);
  for (const [k, v] of Object.entries(T)) writeCSV(`T_${k}.csv`, v);
  summary.tabele = Object.keys(T);
  summary.scenskih_uzoraka = results.length;
  summary.greske_izvrsavanja = results.filter(r => r.error).length;
  summary.ukupno_uzoraka = (summary.experiments.E1?.uzoraka || 0) + (summary.experiments.E2?.uzoraka || 0) + results.length;
  summary.trajanje_s = (Date.now() - t0) / 1000;
  summary.prosjecno_analyze_ms = +(results.reduce((a, r) => a + (r.ms || 0), 0) / Math.max(1, results.length)).toFixed(1);
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ ...summary, T }, null, 1));
  console.log('gotovo', summary.ukupno_uzoraka, 'uzoraka,', summary.scenskih_uzoraka, 'scena,', summary.trajanje_s, 's, grešaka', summary.greske_izvrsavanja);
}
