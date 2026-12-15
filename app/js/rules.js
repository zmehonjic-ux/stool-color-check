// Zdravstvena pravila. Čiste funkcije, bez DOM-a i bez teksta (tekstovi su u i18n.js).
// Izvori: NHS (krvarenje iz čmara, 13. 11. 2026), Mayo Clinic, Cleveland Clinic, NIDDK, BSG smjernice 2019.
// Ovo je pravilo za upućivanje na ljekara, NE dijagnoza i NE klinički validiran algoritam.

import { isSus } from './color.js';

// Nivo 0 = NEMA PRIJAVLJENIH ZNAKOVA UPOZORENJA (2.0.2). To nije potvrda zdravlja i nikad ne proizlazi iz boje.
// Verzija skupa pravila (decide). Mijenja se SAMO kad se promijeni logika koja daje nivo/vrstu preporuke.
// 2.0.3: uz fotografiju nema nivoa 0. 2.0.4 ne mijenja pravila.
export const RULES_VERSION = '2.0.3';
export const LEVELS = { HITNO: 4, ISTI_DAN: 3, USKORO: 2, PRATI: 1, BEZ_PRIJAVLJENIH: 0 };
export const ANS = ['da', 'ne', 'nesig'];

// Hitni simptomi: uvijek se prikazuju, bez obzira na boju, oblik ili fotografiju.
export const EMERGENCY = ['e_bleed', 'e_vomit', 'e_faint', 'e_shock', 'e_pain'];

// Pitanja koja zavise od nalaza (kamera ih ne može vidjeti).
export function contextQuestions(cats = [], bristol = null) {
  const s = new Set(cats), q = [];
  const sus = cats.some(isSus);
  if (s.has('crna')) q.push('c_tar', 'c_iron', 'c_bism', 'c_darkfood');
  if (s.has('crvena') || s.has('tamnocrvena') || s.has('crvenkasta')) q.push('c_redfood');
  if (sus) q.push('c_thin');
  if (s.has('blijeda')) q.push('c_jaund', 'c_barium');
  if (s.has('zuta')) q.push('c_fat');
  if (bristol >= 6) q.push('s_fever', 's_dehyd');
  return [...new Set(q)];
}

// Prošireni (opcioni) unos.
export const EXTENDED = {
  freq: 'number', mucus: 'yn', float: 'yn', oily: 'yn', odor: 'yn', strain: 'yn', pain: 'scale',
  bloat: 'yn', incomplete: 'yn', urgency: 'yn', weightloss: 'yn', duration: 'duration',
  diet: 'text', meds: 'text', notes: 'text'
};
export const DURATIONS = ['d_today', 'd_2_3', 'd_4_7', 'd_1_3w', 'd_3w_plus'];

const yes = (a, k) => a[k] === 'da';
const unsure = (a, k) => a[k] === 'nesig';
const missing = (a, k) => !ANS.includes(a[k]);

// Nivo za jednu kategoriju boje. Objašnjenje iz hrane ili lijekova ne isključuje krvarenje:
// najniži nivo za moguću krv je LJEKAR USKORO.
function colorLevel(cat, a, reasons) {
  switch (cat) {
    case 'crna': {
      const explained = yes(a, 'c_iron') || yes(a, 'c_bism') || yes(a, 'c_darkfood');
      if (yes(a, 'c_tar')) { reasons.push({ k: 'x_black_tar' }); return 4; }
      if (!yes(a, 'c_tar') && a.c_tar !== 'ne') { reasons.push({ k: 'x_black_tar_unknown' }); return 3; }
      if (explained) { reasons.push({ k: 'x_black_explained' }); return 2; }
      reasons.push({ k: 'x_black' }); return 3;
    }
    case 'tamnocrvena':
      if (yes(a, 'c_redfood')) { reasons.push({ k: 'x_maroon_explained' }); return 2; }
      reasons.push({ k: 'x_maroon' }); return 3;
    case 'crvena':
      if (yes(a, 'c_redfood')) { reasons.push({ k: 'x_red_explained' }); return 2; }
      reasons.push({ k: 'x_red' }); return 3;
    case 'crvenkasta':
      reasons.push({ k: yes(a, 'c_redfood') ? 'x_reddish_explained' : 'x_reddish' }); return 2;
    case 'blijeda':
      if (yes(a, 'c_jaund')) { reasons.push({ k: 'x_pale_jaund' }); return 3; }
      if (yes(a, 'c_barium')) { reasons.push({ k: 'x_pale_barium' }); return 2; }
      reasons.push({ k: 'x_pale' }); return 2;
    case 'zuta':
      if (yes(a, 'c_fat')) { reasons.push({ k: 'x_yellow_fat' }); return 2; }
      reasons.push({ k: 'x_yellow' }); return 1;
    case 'zelena': reasons.push({ k: 'x_green' }); return 1;
    // 2.0.2: smeđa boja ne daje nivo. Boja nikad ne smije biti razlog umirujućeg zaključka.
    case 'smeda': return null;
    default: return null;
  }
}

/*
 input = {
   age: 'odrasla' | 'dijete',
   color: { source: 'foto'|'opis'|'nema', grade: 'dobar'|'ogranicen'|'nedovoljan'|null, cats: [], mainCats: [], onlyBrown, sus,
            coverage: 'nema'|'djelimicna'|'dovoljna' (samo foto), confirmed: broj potvrđenih područja,
            marked: broj označenih područja koja nisu isključena, excludedSus: [id] },
   bristol: 1..7 | null,
   answers: { e_bleed: 'da'|'ne'|'nesig', ... },
   ext: { pain: 0..10, mucus: 'da', duration: 'd_3w_plus', weightloss: 'da', ... }
 }
 Vraća { level: 0..4 | null, provisional, missing: [ključevi], reasons: [{k,p}], notes: [ključevi], kind }
*/
export function decide(input) {
  const a = input.answers || {}, ext = input.ext || {}, color = input.color || { source: 'nema', cats: [] };
  const reasons = [], notes = ['n_occult', 'n_not_device'];
  const missingQ = [];
  if (input.age === 'dijete') notes.unshift('n_child');

  // 1. Hitni simptomi imaju prednost nad svim rezultatima fotografije.
  const emYes = EMERGENCY.filter(k => yes(a, k));
  if (emYes.length) {
    for (const k of emYes) reasons.push({ k: 'x_em', p: { q: k } });
    return { level: 4, provisional: false, missing: [], reasons, notes, kind: 'hitno' };
  }
  const emMissing = EMERGENCY.filter(k => missing(a, k));
  const emUnsure = EMERGENCY.filter(k => unsure(a, k));
  missingQ.push(...emMissing);

  const levels = [];
  for (const k of emUnsure) { reasons.push({ k: 'x_em_unsure', p: { q: k } }); levels.push(3); }

  // 2. Boja.
  let colorInformative = false;
  const cats = [...new Set(color.cats || [])];
  const foto = color.source === 'foto', cov = color.coverage;
  // Nijedno područje stolice nije označeno (G-01), za razliku od označenih područja koja su sva odbijena zbog kvaliteta.
  const noRegion = foto && cov === 'nema' && !(color.marked > 0);
  // Područja su označena, ali ih je korisnik sva označio kao "nije stolica".
  const allExcluded = noRegion && color.excluded > 0;
  if (color.source === 'nema') notes.push('n_no_photo');
  else if (noRegion) reasons.push({ k: allExcluded ? 'x_all_excluded' : 'x_no_region' });
  else if (color.grade === 'nedovoljan' && foto) reasons.push({ k: 'x_quality_bad' });
  else {
    const ctx = contextQuestions(cats, input.bristol);
    for (const k of ctx) if (missing(a, k) && !k.startsWith('s_')) missingQ.push(k);
    for (const c of cats) {
      const l = colorLevel(c, a, reasons);
      if (l != null) levels.push(l);
    }
    if (cats.some(isSus) && yes(a, 'c_thin')) {
      const cur = Math.max(...levels, 0);
      reasons.push({ k: 'x_thinners' });
      levels.push(Math.min(3, cur + 1));
    }
    if ((yes(a, 'c_iron') || yes(a, 'c_thin')) && cats.some(isSus)) notes.push('n_dont_stop_meds');
    if (cats.includes('neodredjena')) reasons.push({ k: cats.some(isSus) ? 'x_undetermined_sus' : 'x_undetermined' });
    if (cats.includes('plava')) reasons.push({ k: 'x_blue' });
    if (cats.includes('blijeda') && input.age === 'dijete') notes.push('n_child_pale');
    // Boja je "informativna" samo ako je mjerenje dobro I fotografija dovoljno pokrivena potvrđenim područjima.
    // To je samo uslov da boja NE blokira nivo 0; sama boja nikad ne daje nivo 0.
    colorInformative = color.source === 'opis' ? cats.length > 0 : (color.grade === 'dobar' && cov === 'dovoljna' && cats.length > 0);
    if (foto && color.grade === 'ogranicen') reasons.push({ k: 'x_quality_limited' });
    if (foto && cov === 'djelimicna') reasons.push({ k: 'x_coverage_partial', p: { n: color.confirmed || 0 } });
  }
  if (foto && Array.isArray(color.excludedSus) && color.excludedSus.length) reasons.push({ k: 'x_excluded_sus', p: { list: color.excludedSus.join(', ') } });
  const susColor = cats.some(isSus) && color.grade !== 'nedovoljan';

  // 3. Oblik (Bristolska skala).
  const b = input.bristol;
  if (b) {
    if (b >= 6) for (const k of ['s_fever', 's_dehyd']) if (missing(a, k)) missingQ.push(k);
    let l = [1, 1, 0, 0, 1, 1, 1][b - 1];
    if (b >= 6 && susColor) { l = 3; reasons.push({ k: 'x_bloody_diarrhea' }); }
    else if (b >= 6 && (yes(a, 's_fever') || yes(a, 's_dehyd'))) { l = 3; reasons.push({ k: 'x_diarrhea_fever' }); }
    else if (b === 1 && Number(ext.pain) >= 7) { l = 2; reasons.push({ k: 'x_hard_pain' }); }
    else reasons.push({ k: 'x_bristol', p: { t: b } });
    if (b >= 6 && (unsure(a, 's_fever') || unsure(a, 's_dehyd'))) { l = Math.max(l, 2); reasons.push({ k: 'x_diarrhea_unsure' }); }
    levels.push(l);
  }

  // 4. Prošireni unos.
  const pain = ext.pain === '' || ext.pain == null ? null : Number(ext.pain);
  if (pain != null && pain >= 8) { levels.push(3); reasons.push({ k: 'x_pain_high', p: { v: pain } }); }
  else if (pain != null && pain >= 5) { levels.push(2); reasons.push({ k: 'x_pain_mid', p: { v: pain } }); }
  if (ext.mucus === 'da') { levels.push(susColor ? 3 : 1); reasons.push({ k: susColor ? 'x_mucus_blood' : 'x_mucus' }); }
  if (ext.weightloss === 'da') { levels.push(2); reasons.push({ k: 'x_weightloss' }); }
  const changed = (b && b !== 3 && b !== 4) || susColor || ext.mucus === 'da';
  if (ext.duration === 'd_3w_plus' && changed) { levels.push(2); reasons.push({ k: 'x_3weeks' }); }

  const otherInfo = !!b || pain != null || ['mucus', 'weightloss'].some(k => ext[k] === 'da' || ext[k] === 'ne');
  const informative = colorInformative || otherInfo;
  let level = levels.length ? Math.max(...levels) : null;

  // 5. Bez umirujućeg zaključka kad nedostaju podaci.
  const provisional = missingQ.length > 0;
  let kind = 'ok';
  // Fotografija koja nije dovoljno izmjerena ili pokrivena ne smije dati umirujući zaključak.
  const photoKind = !foto || colorInformative ? null : noRegion ? (allExcluded ? 'nema_stolice' : 'nema_podrucja') : color.grade !== 'dobar' || cov === 'nema' ? 'nema_boje' : 'nepotpuna_pokrivenost';
  // 2.0.3: uz fotografiju nikad nivo 0. Krugovi mogu promašiti mrlju (uzorkovanje), a korisnik može pogrešno potvrditi
  // površinu koja nije stolica. Nivo 0 ostaje moguć samo bez fotografije.
  if (level === 0 && foto) { level = null; kind = photoKind || 'foto_bez_zakljucka'; }
  if (level != null && level <= 1 && emMissing.length) { level = null; kind = 'fali_hitna'; }
  if (level == null && kind === 'ok') kind = photoKind || (otherInfo ? 'nema' : colorInformative ? 'samo_boja' : 'malo_podataka');
  if (level === 0) kind = 'bez_prijavljenih';
  return { level, provisional, missing: missingQ, reasons, notes, kind };
}

// Tri uzastopna kalendarska dana iste promjene boje (lokalni datumi 'YYYY-MM-DD').
export function consecutiveDays(dates, n = 3) {
  const days = [...new Set(dates)].map(s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] - days[i - 1] === 1 ? run + 1 : 1;
    if (run >= n) return true;
  }
  return n <= 1 && days.length > 0;
}
