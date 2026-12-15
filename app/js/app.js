// Korisnički interfejs. Logika je u zasebnim modulima: color.js, image.js (+worker.js), rules.js, data.js, store.js, report.js, i18n.js.
import { t, setLang, LANGS, locale, detectLang, countryFromLangs, fmtNum, fmtDate, fmtDateTime } from './i18n.js';
import { CAT_KEYS, isSus, hex, words, lab as labRaw, deWord } from './color.js';
import { summarize, COVERAGE_MIN } from './image.js';
import { coverageGeometry, sampledPositions } from './geometry.js';
import { decide, EMERGENCY, contextQuestions, DURATIONS } from './rules.js';
import { sanitizeEntry, mergeResave, entryDecision, recomputeEntry, currentAlgo, entryFingerprint, newId, localDate, localTime, filterEntries, stats, repeatAlerts, toCSV, toJSON, parseImport, SYMPTOMS, hasSymptom, addDays, SCHEMA } from './data.js';
import { openStore, migrateStore, wipeEverything, encryptBackup, decryptBackup, cryptoAvailable, onExternalChange, MemStore } from './store.js';
import { buildReport, reportBlocks, blocksToText, blocksToPdf } from './report.js';
import { scene, DEMOS } from './synth.js';

const VERSION = '2.1.1';
// 2.1.1: javna demonstracija (GitHub Pages) je ista aplikacija sa oznakom <meta name="app-variant" content="public-demo">:
// samo nacrtani uzorci i opis boje, bez fotografija, simptoma, procjene, dnevnika i bez trajnog čuvanja.
const PUBLIC_DEMO = (document.querySelector('meta[name="app-variant"]') || {}).content === 'public-demo';
const CHECKED = '2026-12-14';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const COUNTRIES = [['rs', '194'], ['ba', '124'], ['hr', '194'], ['me', '124'], ['mk', '194'], ['si', '112'], ['at', '144'], ['de', '112'], ['ch', '144'], ['eu', '112'], ['us', '911'], ['gb', '999'], ['au', '000']];
// 2.1.0: jezik novog korisnika prema jeziku preglednika (bs/sr/hr/me -> bs, ostalo -> en); sačuvano podešavanje ima prednost.
// 2.1.0: država za broj hitne pomoći prema regiji jezika preglednika (npr. en-US -> SAD i Kanada, en-GB -> Velika
// Britanija, fr-FR -> druga zemlja EU). Bez poznate regije ostaje Srbija, kao ranije. Korisnik je uvijek može promijeniti,
// a sačuvano podešavanje ima prednost. Brojevi hitne pomoći se ne mijenjaju.
const detectCountry = langs => Math.max(0, COUNTRIES.findIndex(x => x[0] === countryFromLangs(langs, COUNTRIES.map(c => c[0]))));
const NAV_LANGS = typeof navigator !== 'undefined' ? (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) : [];
const DEF = { lang: detectLang(NAV_LANGS), theme: 'auto', contrast: false, text: 100, age: 'odrasla', country: detectCountry(NAV_LANGS), countryOk: false, diary: false, dev: false };
// 2.1.1: država iz jezika preglednika je samo PRIJEDLOG (jezik nije lokacija). Broj se smatra potvrđenim tek kad
// korisnik izričito izabere ili potvrdi državu (countryOk).

const S = { settings: { ...DEF }, store: null, entries: [], check: null, ist: { view: 'table', f: {}, month: null }, statP: 7, repP: 30, lastDecision: null };

// ---------- pomoćne ----------
function live(msg) { const el = $('live'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 60); }
function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.title = t('app_name');
}
const ICONS = {
  4: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M21 3h22l18 18v22L43 61H21L3 43V21z" fill="currentColor"/><path d="M32 15v22" stroke="#6b2400" stroke-width="8" stroke-linecap="round"/><circle cx="32" cy="48" r="5" fill="#6b2400"/></svg>',
  3: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5L61 57H3z" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><path d="M32 23v17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="49" r="4" fill="currentColor"/></svg>',
  2: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 16v17l11 7" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>',
  1: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 32C14 16 50 16 60 32 50 48 14 48 4 32z" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="32" cy="32" r="9" fill="currentColor"/></svg>',
  // 2.0.2: neutralna ikona "informacija" umjesto kvačice, da nivo 0 ne izgleda kao potvrda zdravlja.
  0: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="6"/><circle cx="32" cy="19" r="4.5" fill="currentColor"/><path d="M32 30v19" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>',
  n: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="6" stroke-dasharray="8 6"/><path d="M24 24a8 8 0 1 1 11 8c-3 2-3 4-3 7" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="48" r="4" fill="currentColor"/></svg>'
};
const QICON = {
  dobar: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M6 10l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>',
  ogranicen: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M10 2a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
  nedovoljan: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" stroke-width="2.5"/></svg>'
};
const qbadge = g => g ? `<span class="qbadge">${QICON[g]}${esc(t('q_' + g))}</span>` : '';
const lvTag = l => l == null ? `<span class="lvtag">${ICONS.n}${esc(t('lvlnull'))}</span>` : `<span class="lvtag">${ICONS[l]}${esc(t('lvl' + l))}</span>`;
const emergencyNo = () => COUNTRIES[S.settings.country]?.[1] || '112';

// ---------- podešavanja ----------
async function saveSettings() { try { await S.store.setMeta('settings', S.settings); } catch (e) { /* ignore */ } }
function applySettings() {
  const s = S.settings;
  setLang(s.lang);
  document.documentElement.lang = locale().html;
  // 2.1.1: manifest (naziv PWA) i naziv za iOS prema jeziku; manifest u jednom fajlu ne može imati dva jezika.
  { const m = document.querySelector('link[rel="manifest"]'), want = s.lang === 'en' ? 'manifest.en.webmanifest' : 'manifest.webmanifest'; if (m && m.getAttribute('href') !== want) m.setAttribute('href', want); }
  { const a = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (a) a.setAttribute('content', t('app_short')); }
  document.documentElement.style.setProperty('--fs', s.text + '%');
  if (s.theme === 'auto') delete document.body.dataset.scheme; else document.body.dataset.scheme = s.theme;
  document.body.dataset.contrast = s.contrast ? 'high' : 'normal';
  $('tab-dev').hidden = PUBLIC_DEMO || !s.dev;
  applyI18n();
  renderDemoList(); // 2.1.0: nazivi probnih uzoraka prema jeziku (ranije su ostajali na jeziku iz trenutka pokretanja)
  fillCountrySelects();
  $('sLang').value = s.lang; $('sTheme').value = s.theme; $('sText').value = s.text; $('sTextOut').textContent = t('set_text_val', { v: s.text });
  $('sContrast').checked = s.contrast; $('sAge').value = s.age; $('sDiary').checked = s.diary; $('sDev').checked = s.dev;
  $('storageInfo').textContent = S.store && S.store.persistent ? t('storage_idb') : t('storage_mem');
  $('checkedOn').textContent = t('info_checked', { d: fmtDate(CHECKED) });
  $('versionInfo').textContent = t('info_version', { v: VERSION, s: SCHEMA });
}
function fillCountrySelects() {
  const opts = COUNTRIES.map(([c, n], i) => `<option value="${i}">${esc(t('country_' + c))} (${n})</option>`).join('');
  for (const id of ['sCountry', 'sosCountry', 'countryAskSel']) { $(id).innerHTML = opts; $(id).value = String(S.settings.country); }
  $('sosN').textContent = emergencyNo(); $('sosN').href = 'tel:' + emergencyNo();
  const ok = !!S.settings.countryOk, c = COUNTRIES[S.settings.country] || COUNTRIES[0];
  document.querySelector('.sos').classList.toggle('unconfirmed', !ok);
  $('sosUnc').hidden = ok; $('sosUnc').textContent = t('sos_unconfirmed');
  $('countryAsk').hidden = PUBLIC_DEMO || ok;
  $('countryAskText').textContent = t('country_ask_text', { c: t('country_' + c[0]), n: c[1] });
}

// ---------- kartice ----------
const TABS = ['nova', 'ist', 'stat', 'izv', 'pod', 'info', 'dev'];
function showTab(name, focus) {
  if (PUBLIC_DEMO && !['nova', 'pod'].includes(name)) return;
  for (const n of TABS) {
    const b = $('tab-' + n), p = $('p-' + n), on = n === name;
    b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; p.hidden = !on;
  }
  if (focus) $('tab-' + name).focus();
  if (name === 'ist') renderIst();
  if (name === 'stat') renderStat();
  if (name === 'izv') renderRep();
}
function bindTabs() {
  const list = document.querySelector('.tabs');
  list.addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) showTab(b.id.slice(4)); });
  list.addEventListener('keydown', e => {
    const vis = TABS.filter(n => !$('tab-' + n).hidden), cur = vis.indexOf(document.activeElement.id.slice(4));
    if (cur < 0) return;
    let k = null;
    if (e.key === 'ArrowRight') k = (cur + 1) % vis.length; else if (e.key === 'ArrowLeft') k = (cur - 1 + vis.length) % vis.length;
    else if (e.key === 'Home') k = 0; else if (e.key === 'End') k = vis.length - 1;
    if (k != null) { e.preventDefault(); showTab(vis[k], true); }
  });
}
// Grupa dugmadi kao radio (role=radio), sa strelicama.
function segGroup(el, onChange) {
  const btns = () => [...el.querySelectorAll('[role=radio]')];
  const select = (b, fire = true) => { btns().forEach(x => { x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; }); if (fire) onChange(b); };
  el.addEventListener('click', e => { const b = e.target.closest('[role=radio]'); if (b) select(b); });
  el.addEventListener('keydown', e => {
    const all = btns(), i = all.indexOf(document.activeElement); if (i < 0) return;
    let k = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') k = (i + 1) % all.length; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') k = (i - 1 + all.length) % all.length;
    if (k != null) { e.preventDefault(); all[k].focus(); select(all[k]); }
  });
  return { select };
}

// ---------- analiza (Web Worker, uz rezervu u glavnom threadu) ----------
const analyzer = (() => {
  let w = null, failed = !!window.__NO_WORKER, seq = 0, local = null, img = null, pre = null; // __NO_WORKER: samo za automatske UI testove
  const pending = new Map();
  function init() {
    if (w || failed) return;
    try {
      w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      let ready = false;
      const fail = () => { failed = true; try { w.terminate(); } catch (x) { /* */ } w = null; for (const p of pending.values()) p.rej(new Error('worker')); pending.clear(); };
      setTimeout(() => { if (!ready && w) fail(); }, 4000); // worker se nije javio: radi u glavnom threadu
      w.onmessage = e => { if (e.data && e.data.ready) { ready = true; return; } const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.ok ? p.res(e.data.result) : p.rej(new Error(e.data.error)); };
      w.onerror = e => { if (e.preventDefault) e.preventDefault(); failed = true; try { w.terminate(); } catch (x) { /* */ } w = null; for (const p of pending.values()) p.rej(new Error('worker')); pending.clear(); };
    } catch (e) { failed = true; w = null; }
  }
  // Ako worker ne odgovori (npr. preglednik ne podržava module workere), prelazi se na glavni thread.
  const call = (msg, transfer = []) => { init(); if (!w) return Promise.reject(new Error('worker')); return new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => { if (pending.has(id)) { pending.delete(id); failed = true; try { w.terminate(); } catch (x) { /* */ } w = null; rej(new Error('worker timeout')); } }, 20000);
    pending.set(id, { res: v => { clearTimeout(timer); res(v); }, rej: e => { clearTimeout(timer); rej(e); } });
    w.postMessage({ ...msg, id }, transfer);
  }); };
  async function loc() { if (!local) local = await import('./image.js'); if (!pre && img) pre = { gq: local.globalQuality(img), auto: local.autoWhite(img) }; return local; }
  return {
    async load(id) {
      img = { width: id.width, height: id.height, data: id.data }; pre = null;
      try { const buf = id.data.slice().buffer; return await call({ type: 'load', width: id.width, height: id.height, buffer: buf }, [buf]); }
      catch (e) { live(t('err_worker')); await loc(); return pre; }
    },
    async analyze(regions, reference) {
      try { if (failed) throw new Error('worker'); return await call({ type: 'analyze', regions, reference }); }
      catch (e) { const L = await loc(); await new Promise(r => setTimeout(r, 0)); return L.analyze(img, { regions, reference, ...pre }); }
    },
    async segment(gains) {
      try { if (failed) throw new Error('worker'); return await call({ type: 'segment', gains }); }
      catch (e) { const L = await loc(); return L.segment(img, gains ? { gains } : L.makeWB(pre.auto.ref, 'bijela')); }
    },
    async kmeans(regions, gains, k) {
      try { if (failed) throw new Error('worker'); return await call({ type: 'kmeans', regions, gains, k }); }
      catch (e) { const L = await loc(); return L.clusterRegions(img, regions, { gains }, k); }
    },
    clear() { img = null; pre = null; if (w) w.postMessage({ type: 'clear', id: 0 }); }
  };
})();

// ---------- tok provjere ----------
const STEPS = ['photo', 'color', 'shape', 'sym', 'result'];
const lastStep = () => PUBLIC_DEMO ? 1 : STEPS.length - 1; // 2.1.1: javna demonstracija završava opisom boje
function newCheck(mode) {
  return { mode, step: mode === 'nophoto' ? 1 : 0, src: null, iw: 0, ih: 0, regions: [], sel: null, ref: null, refKind: 'bijela', radiusPct: 3,
    analysis: null, stoolConf: {}, manualColor: '', bristol: null, answers: {}, ext: {}, saved: false, saving: false, entryId: newId(), entryTs: null, nextId: 1, view: null, cursor: null, showCursor: false, mode2: 'mark',
    poly: { pts: [], closed: false }, overlay: true, kmeans: null };
}
// 2.0.4: oslobađanje memorije stare provjere (platno fotografije i sloj se odmah smanjuju na 0×0).
function releaseCheck(c) {
  if (!c) return;
  for (const cv of [c.src, c.ovl && c.ovl.canvas]) if (cv && cv.width !== undefined) { try { cv.width = 0; cv.height = 0; } catch (e) { /* */ } }
  c.src = null; c.ovl = null; c.analysis = null; c.kmeans = null;
}
function startCheck(mode) {
  if (PUBLIC_DEMO && mode !== 'demo') return;
  stopSpeech(); analyzer.clear(); releaseCheck(S.check); S.lastDecision = null; setBusy(''); // G-09
  S.check = newCheck(mode);
  for (const id of ['colorOut', 'symOut', 'resOut', 'bris', 'regionList']) $(id).innerHTML = '';
  showTab('nova');
  $('start').hidden = true; $('flow').hidden = false; $('demoBanner').hidden = mode !== 'demo' || PUBLIC_DEMO;
  $('phErr').hidden = true;
  setMode('mark');
  $('radius').value = 3;
  renderStep(true);
}
function restart(focus = true) {
  stopSpeech(); analyzer.clear(); releaseCheck(S.check); S.check = null; S.lastDecision = null; setBusy(''); // G-09
  for (const id of ['colorOut', 'symOut', 'resOut', 'bris', 'regionList']) $(id).innerHTML = '';
  for (const id of ['sCam', 'sPick', 'fCam', 'fPick', 'fReplace']) $(id).value = '';
  $('flow').hidden = true; $('start').hidden = false; $('demoBanner').hidden = true;
  window.scrollTo(0, 0); if (focus) $('sNew').focus();
}
function renderSteps() {
  const c = S.check;
  $('steps').innerHTML = STEPS.slice(0, lastStep() + 1).map((s, i) => {
    const skip = c.mode === 'nophoto' && i === 0, cur = i === c.step, done = i < c.step && !skip;
    const state = skip ? t('step_skipped') : cur ? t('step_current') : done ? t('step_done') : '';
    return `<li class="${skip ? 'skip' : ''} ${done ? 'done' : ''}" ${cur ? 'aria-current="step"' : ''}><button type="button" data-step="${i}" ${skip ? 'disabled' : ''}><b>${i + 1}. ${esc(t('step_' + s))}</b><span class="small">${esc(state)}</span></button></li>`;
  }).join('');
}
async function goStep(i, focus = true) {
  const c = S.check; if (!c) return;
  if (c.mode === 'nophoto' && i === 0) i = 1;
  if (i > 0 && c.step === 0) await flushAnalysis();
  if (S.check !== c) return; // u međuvremenu je započeta nova provjera
  c.step = clamp(i, 0, lastStep());
  renderStep(focus);
}
function renderStep(focus) {
  const c = S.check;
  renderSteps();
  STEPS.forEach((s, i) => { $('st-' + s).hidden = i !== c.step; });
  const first = c.mode === 'nophoto' ? 1 : 0;
  $('back').disabled = c.step <= first;
  $('next').hidden = c.step === lastStep();
  $('pubDemoEnd').hidden = !(PUBLIC_DEMO && c.step === lastStep());
  const st = STEPS[c.step];
  if (st === 'photo') renderPhoto();
  if (st === 'color') renderColor();
  if (st === 'shape') renderBris();
  if (st === 'sym') renderSym();
  if (st === 'result') renderResult();
  if (focus) { const h = $('st-' + st).querySelector('h2'); h && h.focus(); }
}

// ---------- fotografija ----------
function showErr(msg) { const e = $('phErr'); e.hidden = !msg; e.textContent = msg || ''; }
function setBusy(msg) { $('busy').hidden = !msg; $('busy').textContent = msg || ''; }
// 2.0.4: dimenzije iz zaglavlja (JPEG SOF + EXIF orijentacija, PNG IHDR), da se velika fotografija dekodira odmah umanjena.
async function headerDims(file) {
  try {
    const b = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    if (b[0] === 0x89 && b[1] === 0x50) { const v = new DataView(b.buffer); return { w: v.getUint32(16), h: v.getUint32(20), swap: false }; }
    if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
    let i = 2, orient = 1, dims = null;
    const v = new DataView(b.buffer);
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1], len = v.getUint16(i + 2);
      if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) { // Exif
        const t = i + 10, le = b[t] === 0x49, g16 = o => v.getUint16(t + o, le), g32 = o => v.getUint32(t + o, le);
        const ifd = g32(4), n = g16(ifd);
        for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (g16(e) === 0x0112) orient = g16(e + 8); }
      }
      if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) { dims = { h: v.getUint16(i + 5), w: v.getUint16(i + 7) }; break; }
      i += 2 + len;
    }
    return dims ? { ...dims, swap: orient >= 5 && orient <= 8 } : null;
  } catch (e) { return null; }
}
const MAX_SIDE = 1600;
async function decodeImage(file) {
  if (window.createImageBitmap) {
    const hd = window.__NO_RESIZE ? null : await headerDims(file); // __NO_RESIZE: samo za mjerenje memorije u testovima
    if (hd && hd.w && hd.h && Math.max(hd.w, hd.h) > MAX_SIDE) {
      const W = hd.swap ? hd.h : hd.w, H = hd.swap ? hd.w : hd.h, sc = MAX_SIDE / Math.max(W, H);
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: Math.round(W * sc), resizeHeight: Math.round(H * sc), resizeQuality: 'high' });
        if (Math.abs(bmp.width / bmp.height - W / H) < 0.02) return bmp; // provjera da orijentacija odgovara
        bmp.close();
      } catch (e) { /* probaj bez umanjenja */ }
    }
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* probaj <img> */ }
  }
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(u); res(im); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('decode')); };
    im.src = u;
  });
}
async function handleFile(file) {
  if (!file || PUBLIC_DEMO) return;
  if (!S.check || S.check.mode === 'nophoto' || S.check.mode === 'demo') startCheck('foto');
  showErr('');
  if (file.type && !/^image\//.test(file.type)) return showErr(t('err_type'));
  if (file.size > 50 * 1024 * 1024) return showErr(t('err_size', { mb: 50 }));
  const check = S.check, token = Symbol('image'); check.fileToken = token;
  setBusy(t('ph_loading'));
  try {
    const bmp = await decodeImage(file);
    if (S.check !== check || check.fileToken !== token) { bmp.close?.(); return; }
    const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
    if (!W || !H) throw new Error('decode');
    const sc = Math.min(1, MAX_SIDE / Math.max(W, H));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(W * sc)); cv.height = Math.max(1, Math.round(H * sc));
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, cv.width, cv.height);
    if (bmp.close) bmp.close();
    const id = x.getImageData(0, 0, cv.width, cv.height);
    await setImage(cv, id);
  } catch (e) {
    if (S.check === check && check.fileToken === token) showErr(e && (e.name === 'RangeError' || /memory/i.test(e.message)) ? t('err_memory') : t('err_decode'));
  } finally { if (S.check === check && check.fileToken === token) setBusy(''); }
}
async function setImage(canvas, imageData) {
  const c = S.check;
  // G-19: nova fotografija nakon čuvanja je nova provjera u dnevniku (novi ID), da ne prepiše sačuvani zapis.
  if (c.saved || c.entryTs != null) { c.entryId = newId(); c.entryTs = null; c.savedFp = null; }
  if (c.src && c.src !== canvas) { try { c.src.width = 0; c.src.height = 0; } catch (e) { /* */ } }
  invalidateKmeans(c);
  Object.assign(c, { poly: { pts: [], closed: false }, kmeans: null, ovl: null, stoolConf: {} });
  Object.assign(c, { src: canvas, iw: canvas.width, ih: canvas.height, regions: [], stoolConf: {}, sel: null, ref: null, analysis: null, bristol: null, view: null, cursor: { x: canvas.width / 2, y: canvas.height / 2 }, saved: false });
  dropCtxAnswers(false);
  c.step = 0;
  c.loadP = analyzer.load(imageData).catch(() => null);
  renderStep(false);
  revealPhotoWork();
}
// 2.0.4: raspored – visine fiksne trake za hitne slučajeve, sticky kartica i alatne trake idu u CSS varijable,
// da fotografija i sav sadržaj stanu iznad trake (ništa nije trajno pokriveno).
function trackLayout() {
  const root = document.documentElement.style;
  const map = [['--sosH', document.querySelector('.sos')], ['--tnH', document.querySelector('.tabnav')], ['--tbH', document.querySelector('#phWork .toolbar')], ['--hintH', $('hint')]];
  const upd = () => { for (const [v, el] of map) if (el) { const h = el.getBoundingClientRect().height; if (h > 0) root.setProperty(v, Math.ceil(h) + 'px'); } };
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(upd); for (const [, el] of map) if (el) ro.observe(el); }
  addEventListener('resize', upd); upd();
}
// Nakon učitavanja fotografije: alatna traka + fotografija u vidno polje (ispod kartica, iznad trake za hitne slučajeve).
function revealPhotoWork() {
  requestAnimationFrame(() => { const w = $('phWork'); if (!w || w.hidden) return; const r = w.getBoundingClientRect(); const tn = document.querySelector('.tabnav'); const top = tn ? tn.getBoundingClientRect().height : 0; const sos = document.querySelector('.sos'); const bottom = innerHeight - (sos ? sos.getBoundingClientRect().height : 0); if (r.top < top || $('cv').getBoundingClientRect().bottom > bottom) w.scrollIntoView({ block: 'start', behavior: 'instant' }); });
}
function dropCtxAnswers(announce) {
  const c = S.check; let n = 0;
  for (const k of Object.keys(c.answers)) if (k.startsWith('c_')) { delete c.answers[k]; n++; }
  if (n && announce) live(t('answers_reset'));
}
function renderPhoto() {
  const c = S.check, has = !!c.src;
  $('phEmpty').hidden = has; $('phWork').hidden = !has;
  if (!has) return;
  $('radiusOut').textContent = t('radius_val', { v: $('radius').value });
  requestAnimationFrame(() => { if (!c.view) fitView(); draw(); });
  renderRegionList(); hint(); polyInfo();
  $('ovlBtn').setAttribute('aria-pressed', String(!!c.overlay));
}
function fitView() {
  const c = S.check, cv = $('cv'), cw = cv.clientWidth || 300, ch = cv.clientHeight || 300;
  const s = Math.min(cw / c.iw, ch / c.ih);
  c.view = { s, s0: s, ox: -(cw / s - c.iw) / 2, oy: -(ch / s - c.ih) / 2 };
}
function clampView() {
  const c = S.check, v = c.view, cv = $('cv'), cw = cv.clientWidth / v.s, ch = cv.clientHeight / v.s;
  v.ox = cw >= c.iw ? -(cw - c.iw) / 2 : clamp(v.ox, 0, c.iw - cw);
  v.oy = ch >= c.ih ? -(ch - c.ih) / 2 : clamp(v.oy, 0, c.ih - ch);
}
function zoomAt(f, cx, cy) {
  const c = S.check, v = c.view; if (!v) return;
  const px = v.ox + cx / v.s, py = v.oy + cy / v.s;
  v.s = clamp(v.s * f, v.s0, v.s0 * 16);
  v.ox = px - cx / v.s; v.oy = py - cy / v.s;
  clampView(); draw();
}
const rPx = () => { const c = S.check; return Number($('radius').value) / 100 * Math.min(c.iw, c.ih); };
function draw() {
  const c = S.check; if (!c || !c.src || !c.view) return;
  const cv = $('cv'), dpr = window.devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight;
  if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  const x = cv.getContext('2d'), v = c.view;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = getComputedStyle(cv.parentNode).backgroundColor; x.fillRect(0, 0, cw, ch);
  x.save(); x.scale(v.s, v.s); x.translate(-v.ox, -v.oy);
  x.imageSmoothingEnabled = true; x.drawImage(c.src, 0, 0);
  const lw = 2.5 / v.s;
  const ring = (p, r, sq, label, sel) => {
    for (const [col, dash] of [['#000', []], ['#fff', [6 / v.s, 6 / v.s]]]) {
      x.strokeStyle = col; x.lineWidth = (sel ? 2 : 1) * lw * (col === '#000' ? 1.6 : 1); x.setLineDash(dash); x.beginPath();
      if (sq) x.rect(p.x - r, p.y - r, 2 * r, 2 * r); else x.arc(p.x, p.y, r, 0, Math.PI * 2);
      x.stroke();
    }
    x.setLineDash([]);
    const fs = 15 / v.s; x.font = `700 ${fs}px system-ui,sans-serif`;
    const tw = x.measureText(label).width + 8 / v.s, lx = p.x + r * 0.72, ly = p.y - r * 0.72 - fs;
    x.fillStyle = '#000'; x.fillRect(lx, ly, tw, fs * 1.3); x.fillStyle = '#ffd400'; x.fillText(label, lx + 4 / v.s, ly + fs * 1.02);
  };
  // 2.0.4: poluprovidni sloj zatamnjuje SAMO površinu koja nije analizirana; analizirani pikseli se prikazuju bez promjene boje.
  if (c.overlay && c.regions.length) { const o = overlayCanvas(c); if (o) x.drawImage(o, 0, 0); }
  drawPoly(x, c, v, lw);
  for (const r of c.regions) ring(r, r.r, false, String(r.id), r.id === c.sel);
  if (c.ref) ring(c.ref, c.ref.r, true, 'R', false);
  if (c.showCursor && c.cursor) {
    x.lineWidth = lw; const r = rPx();
    for (const col of ['#000', '#ffd400']) {
      x.strokeStyle = col; x.lineWidth = col === '#000' ? lw * 2.2 : lw;
      x.beginPath(); x.moveTo(c.cursor.x - r * 1.6, c.cursor.y); x.lineTo(c.cursor.x + r * 1.6, c.cursor.y); x.moveTo(c.cursor.x, c.cursor.y - r * 1.6); x.lineTo(c.cursor.x, c.cursor.y + r * 1.6); x.stroke();
      x.beginPath(); x.arc(c.cursor.x, c.cursor.y, r, 0, Math.PI * 2); x.stroke();
    }
  }
  x.restore();
  cv.setAttribute('aria-label', t('canvas_label', { n: c.regions.length }));
  $('zVal').textContent = t('zoom_val', { v: Math.round(v.s / v.s0 * 100) });
}
// Krugovi koji ulaze u geometriju: označena područja koja korisnik nije isključio odgovorom „Ne“.
const includedCircles = c => c.regions.filter(r => c.stoolConf[r.id] !== 'ne').map(r => ({ x: r.x, y: r.y, r: r.r }));
function geoNow(c) {
  if (!c || !c.src) return null;
  const key = JSON.stringify([includedCircles(c), c.poly.closed ? c.poly.pts : null, c.iw, c.ih]);
  if (c.geoKey !== key) { c.geoKey = key; c.geo = coverageGeometry(includedCircles(c), c.iw, c.ih, c.poly.closed ? c.poly.pts : null); }
  return c.geo;
}
function overlayCanvas(c) {
  const circles = includedCircles(c), key = JSON.stringify(circles) + c.iw + 'x' + c.ih;
  if (c.ovl && c.ovl.key === key) return c.ovl.canvas;
  const cv = (c.ovl && c.ovl.canvas) || document.createElement('canvas');
  cv.width = c.iw; cv.height = c.ih;
  const g = cv.getContext('2d');
  g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, c.iw, c.ih);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (const r of circles) { g.beginPath(); g.arc(r.x, r.y, r.r, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  c.ovl = { key, canvas: cv };
  return cv;
}
function drawPoly(x, c, v, lw) {
  const P = c.poly.pts; if (!P.length) return;
  for (const [col, w, dash] of [['#000', 3.2, []], ['#ffd400', 1.6, [8 / v.s, 5 / v.s]]]) {
    x.strokeStyle = col; x.lineWidth = w * lw; x.setLineDash(dash); x.beginPath();
    P.forEach((p, i) => i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y));
    if (c.poly.closed) x.closePath();
    x.stroke();
  }
  x.setLineDash([]);
  for (const [i, p] of P.entries()) { const r = (i === 0 ? 6 : 4.5) / v.s; x.fillStyle = '#000'; x.fillRect(p.x - r - lw, p.y - r - lw, 2 * (r + lw), 2 * (r + lw)); x.fillStyle = i === 0 ? '#ffd400' : '#fff'; x.fillRect(p.x - r, p.y - r, 2 * r, 2 * r); }
}
// Brojevi u bosanskom zapisu (decimalni zarez, tačka za hiljade), bez oslanjanja na ICU lokal preglednika.
// 2.1.0: formatiranje brojeva prema jeziku (bs: 1.234,5; en: 1,234.5) iz i18n.js.
const fmt1 = v => (v == null || !isFinite(v)) ? '—' : fmtNum(Math.round(v * 10) / 10, 1);
const fmtN = (v, k) => fmtNum(v, k);
const fmtInt = v => fmtNum(Math.round(v), 0);
// 2.0.5: tri različita broja piksela, da se geometrijski obuhvat ne predstavlja kao izmjerena površina.
// 1) geometrijski obuhvat (unija krugova, coverageGeometry); 2) stvarno uzorkovani pikseli (mreža mjerenja,
// sampledPositions); 3) pikseli prihvaćeni za mjerenje boje (bez odsjaja, samo područja sa dovoljno piksela).
function pixelCounts(c, a) {
  const circles = includedCircles(c);
  const sp = sampledPositions(circles, c.iw, c.ih);
  const inc = (a ? a.regions : []).filter(m => m.stool !== 'ne');
  let acc = 0, glare = 0, few = 0;
  for (const m of inc) {
    if (!(m.n > 0)) continue;
    if (m.ok) { acc += m.valid; glare += m.n - m.valid; } else few++;
  }
  const r = { sampledUnique: sp.unique, sampledSum: sp.sum, accepted: acc, rejectedGlare: glare, regionsTooFew: few };
  try { window.__pxCounts = r; } catch (e) { /* */ }
  return { ...r,
    sampledText: circles.length ? t('geo_sampled', { u: fmtInt(sp.unique), s: fmtInt(sp.sum) }) : t('geo_none'),
    acceptedText: circles.length ? t('geo_accepted', { a: fmtInt(acc), g: fmtInt(glare) }) + (few ? ' ' + t('geo_accepted_few', { n: few }) : '') : t('geo_none') };
}
function geoText(c) {
  const g = geoNow(c); if (!g) return '';
  const parts = [g.circles ? t('geo_photo', { p: fmt1(g.photoPct), n: fmtInt(g.unionPx) }) : t('geo_none')];
  if (g.circles > 1) parts.push(t('geo_overlap', { p: fmt1(g.overlapPct) }));
  parts.push(g.object ? t('geo_object', { p: fmt1(g.object.coveredPct), o: fmt1(g.object.outsidePct) }) + (g.object.simple ? '' : ' ' + t('geo_object_nonsimple')) : t('geo_object_none'));
  return parts.join(' ');
}
function polyInfo() {
  const c = S.check; if (!c) return;
  const n = c.poly.pts.length;
  $('polyRow').hidden = c.mode2 !== 'poly' && !n;
  $('polyDone').disabled = c.poly.closed || n < 3; $('polyUndo').disabled = !n || c.poly.closed; $('polyDel').disabled = !n;
  $('polyInfo').textContent = !n ? (c.mode2 === 'poly' ? t('poly_empty') : '') : c.poly.closed ? t('poly_closed', { n }) : t('poly_open', { n });
}
function addPolyPoint(p) {
  const c = S.check;
  if (c.poly.closed) { live(t('poly_already')); return; }
  const P = c.poly.pts, v = c.view;
  // Dodir blizu prve tačke zatvara granicu.
  if (P.length >= 3 && Math.hypot(P[0].x - p.x, P[0].y - p.y) * v.s < 14) { closePoly(); return; }
  P.push({ x: clamp(p.x, 0, c.iw), y: clamp(p.y, 0, c.ih) });
  live(t('poly_point', { n: P.length })); polyInfo(); draw();
}
function closePoly() {
  const c = S.check; if (!c || c.poly.pts.length < 3) return;
  c.poly.closed = true; c.saved = false; live(t('poly_closed', { n: c.poly.pts.length }));
  polyInfo(); draw(); renderGeo();
}
function renderGeo() { const c = S.check; if (c && c.src) $('geoOut').textContent = geoText(c); if (c && STEPS[c.step] === 'color' && c.analysis) renderColor(); }
function hint() { const c = S.check; $('hint').textContent = c.mode2 === 'ref' ? t('hint_ref') : c.mode2 === 'pan' ? t('hint_pan') : c.mode2 === 'poly' ? t('hint_poly') : t('hint_mark') + (c.regions.length < COVERAGE_MIN ? ' ' + t('hint_cov') : ''); }
function setMode(m) {
  if (S.check) S.check.mode2 = m;
  for (const [id, mm] of [['mMark', 'mark'], ['mRef', 'ref'], ['mPan', 'pan'], ['mPoly', 'poly']]) { $(id).setAttribute('aria-checked', m === mm); $(id).tabIndex = m === mm ? 0 : -1; }
  $('cv').style.cursor = m === 'pan' ? 'grab' : 'crosshair';
  if (S.check && S.check.src) { hint(); polyInfo(); }
}
function addRegionAt(p) {
  const c = S.check;
  if (p.x < 0 || p.y < 0 || p.x >= c.iw || p.y >= c.ih) return;
  if (c.mode2 === 'poly') { addPolyPoint(p); return; }
  if (c.mode2 === 'ref') { c.ref = { x: p.x, y: p.y, r: Math.max(6, rPx()) }; setMode('mark'); }
  else {
    const hit = c.regions.find(r => Math.hypot(r.x - p.x, r.y - p.y) < r.r * 0.6);
    if (hit) { c.sel = hit.id; renderRegionList(); draw(); return; }
    const id = c.nextId++;
    c.regions.push({ id, x: p.x, y: p.y, r: Math.max(3, rPx()) }); c.sel = id;
    live(t('added_region', { n: id }));
  }
  draw(); renderRegionList(); hint(); scheduleAnalysis();
}
function removeRegion(id) {
  const c = S.check; c.regions = c.regions.filter(r => r.id !== id); delete c.stoolConf[id];
  if (c.sel === id) c.sel = c.regions.length ? c.regions[c.regions.length - 1].id : null;
  live(t('removed_region')); draw(); renderRegionList(); scheduleAnalysis();
}
function renderRegionList() {
  const c = S.check, a = c.analysis;
  const catOf = id => { const m = a && a.regions.find(r => r.id === id); return m ? (m.ok ? t('cat_' + m.cat) : t('q_nedovoljan')) : ''; };
  $('regionList').innerHTML = c.regions.length ? c.regions.map(r => `<li><button type="button" class="${r.id === c.sel ? 'pri' : ''}" data-sel="${r.id}" aria-pressed="${r.id === c.sel}">${esc(t('region_n', { n: r.id }))}${catOf(r.id) ? ' · ' + esc(catOf(r.id)) : ''}</button><button type="button" data-del="${r.id}" aria-label="${esc(t('region_del', { n: r.id }))}">✕</button></li>`).join('') : `<li class="small" style="border:0">${esc(t('no_regions'))}</li>`;
  $('geoOut').textContent = geoText(c);
  $('refInfo').innerHTML = c.ref ? `${esc(t('ref_set', { kind: t(c.refKind === 'siva' ? 'ref_grey' : 'ref_white') }))} <button type="button" id="refDel">${esc(t('ref_del'))}</button>` : esc(t('ref_none'));
}
let anaTimer = null, anaSeq = 0, anaPromise = null;
// 2.0.5: svaka promjena ulaza analize (fotografija, područja, veličina kruga, potvrda, referenca/balans bijele)
// poništava K-means rezultat i povećava reviziju; rezultat izračuna pokrenutog za stariju reviziju se odbacuje.
function invalidateKmeans(c = S.check) {
  if (!c) return;
  c.kmRev = (c.kmRev || 0) + 1;
  if (c.kmeans) { c.kmeans = null; const o = document.getElementById('kmOut'); if (o) o.innerHTML = ''; }
  else { const o = document.getElementById('kmOut'); if (o && o.textContent) o.innerHTML = ''; }
}
function scheduleAnalysis() { invalidateKmeans(); clearTimeout(anaTimer); anaTimer = setTimeout(() => { anaTimer = null; anaPromise = runAnalysis(); }, 150); }
async function flushAnalysis() { if (anaTimer) { clearTimeout(anaTimer); anaTimer = null; anaPromise = runAnalysis(); } if (anaPromise) await anaPromise; }
const sig = a => a ? a.summary.cats.join(',') + '|' + a.summary.grade : '';
// Potvrda "Je li ovo stolica?" mijenja samo zbirni opis i pokrivenost, ne i mjerenje: računa se ovdje, bez nove analize.
function applyConf(a, c) {
  if (!a) return a;
  for (const m of a.regions) m.stool = c.stoolConf[m.id] || null;
  a.summary = summarize(a.regions, a.photoGrade); a.grade = a.summary.grade;
  return a;
}
function setConf(id, v) {
  const c = S.check; if (!c || !c.analysis) return;
  if (v) c.stoolConf[id] = v; else delete c.stoolConf[id];
  const before = sig(c.analysis);
  invalidateKmeans(c);
  applyConf(c.analysis, c); c.saved = false;
  if (before !== sig(c.analysis)) dropCtxAnswers(true);
  renderRegionList();
  const keep = document.activeElement && document.activeElement.name;
  renderColor();
  if (keep) { const el = document.querySelector(`input[name="${keep}"]:checked`) || document.querySelector(`input[name="${keep}"]`); el && el.focus(); }
  live(t('cov_' + c.analysis.summary.coverage) + '. ' + t('cov_detail', { c: c.analysis.summary.confirmed, u: c.analysis.summary.unconfirmed, e: c.analysis.summary.excluded }));
}
async function runAnalysis() {
  const c = S.check; if (!c || !c.src) return;
  const my = ++anaSeq;
  const regions = c.regions.map(r => ({ id: r.id, x: r.x, y: r.y, r: r.r, stool: c.stoolConf[r.id] || null }));
  const reference = c.ref ? { x: c.ref.x, y: c.ref.y, r: c.ref.r, kind: c.refKind } : null;
  if (!regions.length) { if (c.analysis) dropCtxAnswers(true); c.analysis = null; renderRegionList(); return; }
  setBusy(t('ph_analyzing'));
  try {
    await c.loadP;
    const res = await analyzer.analyze(regions, reference);
    if (my !== anaSeq || c !== S.check) return;
    applyConf(res, c);
    if (c.analysis && sig(c.analysis) !== sig(res)) dropCtxAnswers(true);
    c.analysis = res; c.saved = false;
    renderRegionList(); live(t('ph_ready'));
    if (STEPS[c.step] === 'color') renderColor();
  } catch (e) { showErr(t('err_generic', { e: e.message })); }
  finally { if (my === anaSeq) setBusy(''); }
}
function bindCanvas() {
  const cv = $('cv'), ptrs = new Map(); let g = null;
  const toImg = (cx, cy) => { const v = S.check.view, b = cv.getBoundingClientRect(); return { x: v.ox + (cx - b.left) / v.s, y: v.oy + (cy - b.top) / v.s }; };
  cv.addEventListener('pointerdown', e => {
    if (!S.check || !S.check.view) return;
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = S.check.view;
    if (ptrs.size === 1) g = { type: 'tap', sx: e.clientX, sy: e.clientY, ox: v.ox, oy: v.oy, moved: false };
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; g = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), moved: true }; }
  });
  cv.addEventListener('pointermove', e => {
    if (!g || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = S.check.view, b = cv.getBoundingClientRect();
    if (g.type === 'pinch' && ptrs.size === 2) {
      const [p, q] = [...ptrs.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
      zoomAt(d / g.d, (p.x + q.x) / 2 - b.left, (p.y + q.y) / 2 - b.top); g.d = d; return;
    }
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (S.check.mode2 === 'pan' || Math.hypot(dx, dy) > 10 || g.moved) {
      g.moved = true; v.ox = g.ox - dx / v.s; v.oy = g.oy - dy / v.s; clampView(); draw();
    }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (g && g.type === 'tap' && !g.moved && e.type === 'pointerup' && S.check.mode2 !== 'pan') addRegionAt(toImg(e.clientX, e.clientY));
    if (!ptrs.size) g = null;
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { if (!S.check || !S.check.view) return; e.preventDefault(); const b = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - b.left, e.clientY - b.top); }, { passive: false });
  cv.addEventListener('focus', () => { if (S.check) { S.check.showCursor = true; draw(); } });
  cv.addEventListener('blur', () => { if (S.check) { S.check.showCursor = false; draw(); } });
  cv.addEventListener('keydown', e => {
    const c = S.check; if (!c || !c.src) return;
    const step = Math.max(3, Math.min(c.iw, c.ih) * 0.02) * (e.shiftKey ? 4 : 1);
    const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (mv) { e.preventDefault(); moveCursor(mv[0] * step, mv[1] * step); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addRegionAt(c.cursor); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomToCursor(1.25); }
    else if (e.key === '-') { e.preventDefault(); zoomToCursor(0.8); }
    else if (e.key === '0') { e.preventDefault(); fitView(); draw(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (c.mode2 === 'poly' && c.poly.pts.length && !c.poly.closed) { c.poly.pts.pop(); polyInfo(); draw(); } else if (c.sel != null) removeRegion(c.sel); }
    else if (e.key === 'Escape' && c.mode2 === 'poly') { e.preventDefault(); closePoly(); }
  });
  new ResizeObserver(() => { if (S.check && S.check.src && S.check.view) { const v = S.check.view, s0 = v.s0; fitView(); const f = v.s / s0; if (f > 1) zoomAt(f, 0, 0); draw(); } }).observe(cv);
}
function moveCursor(dx, dy) {
  const c = S.check; c.showCursor = true;
  c.cursor = { x: clamp(c.cursor.x + dx, 0, c.iw - 1), y: clamp(c.cursor.y + dy, 0, c.ih - 1) };
  const v = c.view, cv = $('cv'), w = cv.clientWidth / v.s, h = cv.clientHeight / v.s;
  if (c.cursor.x < v.ox || c.cursor.x > v.ox + w || c.cursor.y < v.oy || c.cursor.y > v.oy + h) { v.ox = c.cursor.x - w / 2; v.oy = c.cursor.y - h / 2; clampView(); }
  draw();
}
function zoomToCursor(f) { const c = S.check, v = c.view; zoomAt(f, (c.cursor.x - v.ox) * v.s, (c.cursor.y - v.oy) * v.s); }

// ---------- opis boje ----------
function renderColor() {
  const c = S.check, out = $('colorOut');
  if (c.mode === 'nophoto') {
    out.innerHTML = `<fieldset class="q"><legend>${esc(t('color_manual'))}</legend><p class="small">${esc(t('color_manual_help'))}</p>
      <div class="yn">${['', ...CAT_KEYS.filter(k => k !== 'neodredjena' && k !== 'plava')].map(k => `<label><input type="radio" name="manualColor" value="${k}" ${c.manualColor === k ? 'checked' : ''}>${esc(k ? t('cat_' + k) : t('color_unknown'))}</label>`).join('')}</div></fieldset>`;
    return;
  }
  const a = c.analysis;
  if (!a || !a.regions.length) { out.innerHTML = `<p>${esc(c.src ? t('col_none_photo') : t('col_none'))}</p>`; return; }
  const s = a.summary;
  const notes = a.notes.map(k => `<li>${esc(t(PUBLIC_DEMO && k === 'r_border_sus' ? 'r_border' : k))}</li>`).join('');
  const f1 = v => fmt1(v);
  // 2.0.2: tri odvojena dijela. 1) kvalitet mjerenja boje, 2) pokrivenost fotografije, 3) opis boje.
  // Zdravstvene informacije su samo na koraku Rezultat.
  let html = `<div class="rcard" id="secQuality"><div class="rhead"><h3>${esc(t('quality_title'))}</h3><span>${qbadge(s.grade)}</span></div>
    <p class="small">${esc(t('quality_expl'))}</p>
    ${s.grade === 'nedovoljan' ? `<p><strong>${esc(t('q_refused'))}</strong></p>` : ''}
    ${notes ? `<ul class="reasons">${notes}</ul>` : ''}${s.grade !== 'dobar' ? tipsHtml() : ''}</div>`;
  const g = geoNow(c);
  const px = pixelCounts(c, a);
  html += `<div class="rcard" id="secCoverage"><div class="rhead"><h3>${esc(t('cov_title'))}</h3><span class="qbadge">${esc(t('cov_' + s.coverage))}</span></div>
    <p class="small">${esc(t('cov_expl'))}</p>
    <dl class="kv geo">
      <dt>${esc(t('geo_h_count'))}</dt><dd>${esc(t('cov_detail', { c: s.confirmed, u: s.unconfirmed, e: s.excluded }))}</dd>
      <dt>${esc(t('geo_h_photo'))}</dt><dd id="geoPhoto">${esc(g && g.circles ? t('geo_photo', { p: fmt1(g.photoPct), n: fmtInt(g.unionPx) }) : t('geo_none'))}</dd>
      <dt>${esc(t('geo_h_sampled'))}</dt><dd id="geoSampled">${esc(px.sampledText)}</dd>
      <dt>${esc(t('geo_h_accepted'))}</dt><dd id="geoAccepted">${esc(px.acceptedText)}</dd>
      <dt>${esc(t('geo_h_overlap'))}</dt><dd id="geoOverlap">${esc(g && g.circles > 1 ? t('geo_overlap_detail', { p: fmt1(g.overlapPct), r: fmt1(g.redundantPct) }) : t('geo_overlap_na'))}</dd>
      <dt>${esc(t('geo_h_object'))}</dt><dd id="geoObject">${esc(g && g.object ? t('geo_object', { p: fmt1(g.object.coveredPct), o: fmt1(g.object.outsidePct) }) + (g.object.simple ? '' : ' ' + t('geo_object_nonsimple')) : t('geo_object_none'))}</dd>
    </dl>
    <p class="small">${esc(t('geo_note'))}</p>
    ${s.coverage !== 'dovoljna' ? `<p><strong>${esc(t('cov_rec'))}</strong></p>` : ''}</div>`;
  html += `<div class="rcard" id="secColor"><div class="rhead"><h3>${esc(t('col_summary'))}</h3></div>`;
  if (s.grade === 'nedovoljan') html += `<p>${esc(t('res_color_refused'))}</p>`;
  else html += `<p>${esc(t('col_regions_n', { n: s.usable, m: s.total - s.excluded }))} ${s.conflict ? esc(t('col_conflict')) : ''}</p>
      <p class="rname">${s.cats.map(k => esc(t('cat_' + k))).join(' · ')} ${!PUBLIC_DEMO && s.sus ? `<span class="tagsus">${esc(t('col_possible_blood'))}</span>` : ''}</p>`;
  html += `<p class="small">${esc(t(PUBLIC_DEMO ? 'pubdemo_color_note' : 'res_color_note'))}</p>
    <details class="tech"><summary>${esc(t('col_tech'))}</summary><dl class="kv">
      <dt>${esc(t('tech_photo_grade'))}</dt><dd>${esc(t('q_' + s.photoGrade))}</dd>
      ${s.maxDE != null ? `<dt>${esc(t('tech_de_regions'))}</dt><dd>${f1(s.maxDE)} (${esc(t(deWord(s.maxDE)))})</dd>` : ''}
      ${s.dePairs && s.dePairs.length ? `<dt>${esc(t('tech_de_pairs'))}</dt><dd><ul class="reasons">${s.dePairs.map(p => `<li>${esc(t('tech_de_pair', { a: p.a, b: p.b, d: f1(p.de00), w: t(deWord(p.de00)) }))}</li>`).join('')}</ul></dd>` : ''}
    </dl><p class="small">${esc(t('de_note'))}</p>
    <div class="row"><button type="button" id="kmBtn">${esc(t('km_btn'))}</button></div><div id="kmOut" aria-live="polite">${kmeansHtml(c.kmeans)}</div>
    </details></div>`;
  for (const m of a.regions) html += regionCard(m, a);
  out.innerHTML = html;
  drawCrops();
}
// Uvećan isječak područja za potvrdu "Je li ovo stolica?". Crta se iz slike u memoriji; ništa se ne čuva.
function drawCrops() {
  const c = S.check; if (!c || !c.src) return;
  for (const cv of $('colorOut').querySelectorAll('canvas[data-crop]')) {
    const r = c.regions.find(x => x.id === Number(cv.dataset.crop)); if (!r) continue;
    const x = cv.getContext('2d'), k = r.r * 1.8;
    x.fillStyle = '#777'; x.fillRect(0, 0, cv.width, cv.height);
    x.drawImage(c.src, r.x - k, r.y - k, 2 * k, 2 * k, 0, 0, cv.width, cv.height);
    const sc = cv.width / (2 * k);
    for (const [col, w] of [['#000', 4], ['#ffd400', 2]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(cv.width / 2, cv.height / 2, r.r * sc, 0, Math.PI * 2); x.stroke(); }
  }
}
function confHtml(m) {
  const v = S.check.stoolConf[m.id] || '';
  return `<div class="conf"><canvas class="crop" width="132" height="132" data-crop="${m.id}" role="img" aria-label="${esc(t('stool_crop', { n: m.id }))}"></canvas>
    <fieldset class="q"><legend>${esc(t('stool_q'))}</legend><div class="yn">${['da', 'ne', 'nesig'].map(k => `<label><input type="radio" name="stool_${m.id}" value="${k}" ${v === k ? 'checked' : ''}>${esc(t('stool_' + k))}</label>`).join('')}</div></fieldset></div>`;
}
function tipsHtml() { return `<details><summary>${esc(t('tips_title'))}</summary><ul class="reasons">${[1, 2, 3, 4, 5].map(i => `<li>${esc(t('tip' + i))}</li>`).join('')}</ul></details>`; }
function regionCard(m, a) {
  const head = `<div class="rhead"><h3>${esc(t('region_n', { n: m.id }))}${m.ok ? ': ' + esc(t('cat_' + m.cat)) : ''}</h3><span>${qbadge(m.grade)}</span></div>`;
  const rs = m.reasons.map(k => `<li>${esc(t(PUBLIC_DEMO && k === 'r_border_sus' ? 'r_border' : k))}</li>`).join('');
  const conf = confHtml(m) + (m.stool === 'ne' ? `<p><strong>${esc(t('stool_excluded'))}</strong></p>` : '');
  if (!m.ok) return `<div class="rcard">${head}${conf}<p><strong>${esc(t('col_refused'))}</strong></p><ul class="reasons">${rs}</ul></div>`;
  const w = words(m.lab), wO = words(labOf(m.orig));
  const pct = v => clamp(v, 0, 100).toFixed(0);
  const f = v => fmt1(v);
  return `<div class="rcard ${m.stool === 'ne' ? 'excluded' : ''}">${head}${conf}
    ${!PUBLIC_DEMO && (isSus(m.cat) || m.minors.length || (m.cat === 'neodredjena' && m.candidates.some(isSus))) ? `<p><span class="tagsus">${esc(t('col_possible_blood'))}</span></p>` : ''}
    <div class="swatches">
      <div class="sw"><i style="background:${hex(m.orig)}" role="img" aria-label="${esc(t('col_swatch', { w: wO.map(t).join(', ') }))}"></i><span>${esc(t('col_orig'))}<br><b>${esc(wO.map(t).join(', '))}</b></span></div>
      <div class="sw"><i style="background:${hex(m.corr)}" role="img" aria-label="${esc(t('col_swatch', { w: w.map(t).join(', ') }))}"></i><span>${esc(t('col_corr'))}<br><b>${esc(w.map(t).join(', '))}</b></span></div>
    </div>
    <div class="bars">
      <div class="bar"><span>${esc(t('col_brightness'))}</span><i><b style="width:${pct(m.lab.L)}%"></b></i><em>${esc(t(w[0]))}</em></div>
      <div class="bar"><span>${esc(t('col_redness'))}</span><i><b style="width:${pct(m.lab.a * 1.6)}%"></b></i><em>${esc(t(w[1]))}</em></div>
      <div class="bar"><span>${esc(t('col_yellowness'))}</span><i><b style="width:${pct(m.lab.b * 1.6)}%"></b></i><em>${esc(t(w[2]))}</em></div>
    </div>
    ${m.minors.map(x => `<p><strong>${esc(t('col_minor', { cat: t('cat_' + x.cat), p: Math.round(x.share * 100) }))}</strong></p>`).join('')}
    ${m.cat === 'neodredjena' || m.borderline ? `<p>${esc(t('col_candidates', { list: m.candidates.map(k => t('cat_' + k)).join(', ') }))}</p>` : ''}
    ${rs ? `<ul class="reasons">${rs}</ul>` : ''}
    <details class="tech"><summary>${esc(t('col_tech'))}</summary><dl class="kv">
      <dt>${esc(t('tech_rgb_o'))}</dt><dd>${m.orig.map(v => Math.round(v)).join(', ')}</dd>
      <dt>${esc(t('tech_rgb_c'))}</dt><dd>${m.corr.map(v => Math.round(v)).join(', ')}</dd>
      <dt>${esc(t('tech_hex'))}</dt><dd>${hex(m.orig)} / ${hex(m.corr)}</dd>
      <dt>${esc(t('tech_lab'))}</dt><dd>L* ${f(m.lab.L)}, a* ${f(m.lab.a)}, b* ${f(m.lab.b)}</dd>
      <dt>${esc(t('tech_hsv'))}</dt><dd>H ${Math.round(m.hsv.h)}°, S ${Math.round(m.hsv.s * 100)} %, V ${Math.round(m.hsv.v * 100)} %</dd>
      <dt>${esc(t('tech_px'))}</dt><dd>${m.valid} / ${m.n}</dd>
      <dt>${esc(t('tech_glare'))}</dt><dd>${Math.round(m.glareFrac * 100)} %</dd>
      <dt>${esc(t('tech_hist'))}</dt><dd>${Object.entries(m.hist).map(([k, v]) => `${esc(t('cat_' + k))} ${Math.round(v * 100)} %`).join(', ')}</dd>
      <dt>${esc(t('tech_wb'))}</dt><dd>${esc(a.wb.source === 'rucno' ? t('wb_manual', { k: t(a.wb.kind === 'siva' ? 'ref_grey' : 'ref_white') }) : t('wb_auto', { m: t('wbm_' + a.auto.method) }))}</dd>
      <dt>${esc(t('tech_gains'))}</dt><dd>${a.wb.gains.map(g => fmtN(g, 2)).join('; ')}</dd>
      ${m.noise ? `<dt>${esc(t('tech_noise'))}</dt><dd>${f(m.noise.sigma)}</dd>` : ''}
      ${m.deWB != null ? `<dt>${esc(t('tech_de_wb'))}</dt><dd>${f(m.deWB)} (${esc(t(deWord(m.deWB)))})</dd>` : ''}
      ${m.deSpread != null ? `<dt>${esc(t('tech_de_spread'))}</dt><dd>${f(m.deSpread)} (${esc(t(deWord(m.deSpread)))})</dd>` : ''}
    </dl><p class="small">${esc(t('de_note'))}</p>${statsHtml(m)}</details></div>`;
}
// 2.0.4: opisna statistika područja (percentili, IQR, disperzija, histogram nijansi, stabilnost kategorije).
const HUE_NAMES = ['hue_0', 'hue_30', 'hue_60', 'hue_90', 'hue_120', 'hue_150', 'hue_180', 'hue_210', 'hue_240', 'hue_270', 'hue_300', 'hue_330'];
const hueName = b => b ? t(HUE_NAMES[b.from / 30]) + ` (${b.from}–${b.to}°, ${Math.round(b.share * 100)} %)` : '—';
function statsHtml(m) {
  const S2 = m.stats; if (!S2) return '';
  const f = v => fmt1(v), r0 = v => Math.round(v);
  const row = (name, d, fn = f) => `<tr><th scope="row">${esc(name)}</th>${['p5', 'p25', 'p50', 'p75', 'p95', 'iqr'].map(k => `<td>${fn(d[k])}</td>`).join('')}</tr>`;
  const st = m.stability;
  return `<h4>${esc(t('st_title'))}</h4><p class="small">${esc(t('st_note'))}</p>
    <div class="tablewrap"><table class="pct"><caption class="sr-only">${esc(t('st_title'))}</caption><thead><tr><th scope="col">${esc(t('st_channel'))}</th>${['P5', 'P25', 'P50', 'P75', 'P95', 'IQR'].map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>
      ${row('R', S2.rgb[0], r0)}${row('G', S2.rgb[1], r0)}${row('B', S2.rgb[2], r0)}${row('L*', S2.lab[0])}${row('a*', S2.lab[1])}${row('b*', S2.lab[2])}
    </tbody></table></div>
    <dl class="kv">
      <dt>${esc(t('st_median_rgb'))}</dt><dd>${S2.medianRGB.map(r0).join(', ')}</dd>
      <dt>${esc(t('st_median_lab'))}</dt><dd>L* ${f(S2.medianLab.L)}, a* ${f(S2.medianLab.a)}, b* ${f(S2.medianLab.b)}</dd>
      <dt>${esc(t('st_disp'))}</dt><dd>${esc(t('st_disp_val', { m: f(S2.dispersion.deMedian), p: f(S2.dispersion.deP95), l: f(S2.dispersion.madLab[0]), a: f(S2.dispersion.madLab[1]), b: f(S2.dispersion.madLab[2]) }))}</dd>
      <dt>${esc(t('st_hue_dom'))}</dt><dd>${esc(hueName(S2.hue.dominant))}</dd>
      <dt>${esc(t('st_hue_sec'))}</dt><dd>${esc(hueName(S2.hue.secondary))}</dd>
      <dt>${esc(t('st_achrom'))}</dt><dd>${Math.round(S2.hue.achromatic * 100)} %</dd>
      ${st ? `<dt>${esc(t('st_main_share'))}</dt><dd>${Math.round(st.mainShare * 100)} %</dd><dt>${esc(t('st_unstable'))}</dt><dd>${Math.round(st.unstableShare * 100)} % (${esc(t('st_checked', { n: st.checked }))})</dd>` : ''}
    </dl>
    <p class="small">${esc(t('st_uncert_note'))}</p>
    <div class="huebars" role="list" aria-label="${esc(t('st_hue_hist'))}">${S2.hue.bins.map((v, i) => `<span role="listitem" aria-label="${esc(t(HUE_NAMES[i]) + ' ' + (i * 30) + '–' + (i * 30 + 30) + '°: ' + Math.round(v * 100) + ' %')}">${i * 30}–${i * 30 + 30}°</span><i aria-hidden="true"><b style="width:${(v * 100).toFixed(1)}%"></b></i><span aria-hidden="true">${Math.round(v * 100)} %</span>`).join('')}</div>`;
}
function kmeansHtml(k) {
  if (!k) return '';
  if (k.error) return `<p class="err">${esc(k.error)}</p>`;
  return `<p class="small">${esc(t('km_note'))}</p><p>${esc(t('km_meta', { k: k.k, n: k.n, i: k.iterations }))}</p><ul class="clusters">${k.clusters.map((cl, i) => `<li><span class="swatchi" style="display:inline-block;width:1.2em;height:1.2em;vertical-align:middle;border:1px solid var(--ink);background:${hex(cl.nearestCat.rgb)}" aria-hidden="true"></span> ${esc(t('km_cluster', { i: i + 1, p: Math.round(cl.share * 100), L: fmt1(cl.lab.L), a: fmt1(cl.lab.a), b: fmt1(cl.lab.b), c: t('cat_' + cl.nearestCat.cat) }))}</li>`).join('')}</ul>
    ${k.pairs.length ? `<p class="small">${esc(k.pairs.map(p => t('km_pair', { i: p.i + 1, j: p.j + 1, d: fmt1(p.de00) })).join(' · '))}</p>` : ''}`;
}
async function runKmeans() {
  const c = S.check; if (!c || !c.analysis) return;
  await flushAnalysis(); // balans bijele i područja moraju biti aktuelni prije izračuna
  if (S.check !== c || !c.analysis) return;
  const rev = c.kmRev || 0;
  const regions = c.regions.map(r => ({ x: r.x, y: r.y, r: r.r, stool: c.stoolConf[r.id] || null }));
  $('kmOut').textContent = t('ph_analyzing');
  let res;
  try { res = (await analyzer.kmeans(regions, c.analysis.wb.gains, 3)) || { error: t('km_none') }; }
  catch (e) { res = { error: t('err_generic', { e: e.message }) }; }
  if (S.check !== c || (c.kmRev || 0) !== rev) return; // zastarjeli rezultat (ulaz se promijenio u međuvremenu)
  c.kmeans = res;
  if ($('kmOut')) $('kmOut').innerHTML = kmeansHtml(c.kmeans);
}
// CIELAB originala za opis "kako je kamera snimila"
const labOf = rgb => labRaw(...rgb);

// ---------- Bristol ----------
const SH = [
  '<circle cx="22" cy="30" r="9"/><circle cx="46" cy="22" r="8"/><circle cx="66" cy="34" r="9"/><circle cx="92" cy="24" r="8"/><circle cx="114" cy="33" r="9"/>',
  [24, 42, 60, 78, 96, 114].map((x, i) => `<circle cx="${x}" cy="${28 + (i % 2 ? -3 : 3)}" r="13"/>`).join(''),
  '<rect x="10" y="16" width="120" height="24" rx="12"/><path d="M40 17l5 9-4 6M72 17l-4 8 5 7M100 39l4-9-3-7" stroke="var(--bg)" stroke-width="3" fill="none"/>',
  '<path d="M14 36C40 10 70 46 126 20" stroke="currentColor" stroke-width="20" stroke-linecap="round" fill="none"/>',
  '<ellipse cx="28" cy="30" rx="18" ry="11"/><ellipse cx="72" cy="26" rx="20" ry="12"/><ellipse cx="114" cy="31" rx="16" ry="10"/>',
  '<path d="M12 34l6-12 8 5 6-10 9 8 5-6 4 12 8 3-8 8-12-2-10 6-8-6z"/><path d="M76 30l7-11 8 6 9-8 6 9 9-2-2 11 8 7-12 4-9-4-10 5-6-8z"/>',
  '<path d="M8 38c14-10 22 2 36-4s20-10 34-2 24 6 34-2 18 2 20 8c-30 10-90 10-124 0z"/><circle cx="40" cy="24" r="2"/><circle cx="96" cy="22" r="2"/>'
];
function renderBris() {
  const c = S.check, b = c.bristol;
  $('bris').innerHTML = SH.map((sh, i) => `<button type="button" role="radio" data-b="${i + 1}" aria-checked="${b === i + 1}" tabindex="${(b ? b === i + 1 : i === 0) ? 0 : -1}"><svg viewBox="0 0 140 54" fill="currentColor" aria-hidden="true">${sh}</svg><strong>${esc(t('sh_type', { n: i + 1 }))}</strong><span>${esc(t('b' + (i + 1)))}</span></button>`).join('')
    + `<button type="button" role="radio" data-b="0" aria-checked="${b == null && c.brisTouched ? 'true' : 'false'}" tabindex="-1"><strong>${esc(t('sh_unknown'))}</strong><span>${esc(t('sh_unknown_sub'))}</span></button>`;
}

// ---------- simptomi ----------
const ansGroup = (k, val, legend, cls = '') => `<fieldset class="q ${cls}"><legend>${esc(legend)}</legend><div class="yn">${['da', 'ne', 'nesig'].map(v => `<label><input type="radio" name="${k}" value="${v}" ${val === v ? 'checked' : ''}>${esc(t('ans_' + v))}</label>`).join('')}${val ? `<button type="button" class="small" data-clear="${k}">${esc(t('ans_clear'))}</button>` : ''}</div></fieldset>`;
function colorCats(c) {
  if (c.mode === 'nophoto') return c.manualColor ? [c.manualColor] : [];
  const a = c.analysis; if (!a || !a.regions.length || a.summary.grade === 'nedovoljan') return [];
  return a.summary.cats;
}
function renderSym() {
  const c = S.check, ctx = contextQuestions(colorCats(c), c.bristol);
  const ext = c.ext;
  const yn = k => ansGroup('x_' + k, ext[k], t('ext_' + k));
  $('symOut').innerHTML = `
    <section class="qsec em" aria-labelledby="emH"><h3 id="emH"><span class="sosico" aria-hidden="true">!</span>${esc(t('sym_em_title'))}</h3><p class="small">${esc(t('sym_em_help'))}</p>
      ${EMERGENCY.map(k => ansGroup(k, c.answers[k], t(k), 'em')).join('')}<div id="emNow" role="alert" class="verdict L4" hidden></div></section>
    <section class="qsec" aria-labelledby="ctxH"><h3 id="ctxH">${esc(t('sym_ctx_title'))}</h3><p class="small">${esc(t('sym_ctx_help'))}</p>
      ${ctx.length ? ctx.map(k => ansGroup(k, c.answers[k], t(k))).join('') : `<p>${esc(t('sym_ctx_none'))}</p>`}</section>
    <details class="qsec" ${Object.keys(ext).length ? 'open' : ''}><summary><h3 style="display:inline">${esc(t('ext_title'))}</h3></summary><p class="small">${esc(t('ext_help'))}</p>
      <div class="extgrid">
        <label class="field"><span>${esc(t('ext_freq'))}</span><input type="number" inputmode="numeric" min="0" max="50" id="x_freq" value="${ext.freq ?? ''}"></label>
        <label class="field"><span>${esc(t('ext_pain'))}</span><select id="x_pain"><option value="">${esc(t('pain_none'))}</option>${Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${ext.pain === i ? 'selected' : ''}>${esc(t('pain_val', { v: i }))}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(t('ext_duration'))}</span><select id="x_duration"><option value="">${esc(t('d_none'))}</option>${DURATIONS.map(d => `<option value="${d}" ${ext.duration === d ? 'selected' : ''}>${esc(t(d))}</option>`).join('')}</select></label>
      </div>
      ${['mucus', 'float', 'oily', 'odor', 'strain', 'bloat', 'incomplete', 'urgency', 'weightloss'].map(yn).join('')}
      <div class="extgrid">
        ${['diet', 'meds', 'notes'].map(k => `<label class="field"><span>${esc(t('ext_' + k))}</span><textarea id="x_${k}" maxlength="2000">${esc(ext[k] || '')}</textarea></label>`).join('')}
      </div></details>`;
  renderEmergencyNow();
}
function renderEmergencyNow() {
  const el = $('emNow'); if (!el || !S.check) return;
  const active = EMERGENCY.some(k => S.check.answers[k] === 'da');
  // G-18: role="alert" se najavljuje samo kad se stanje promijeni, ne pri svakom odgovoru.
  if (el.dataset.active === String(active) && el.dataset.no === emergencyNo()) return;
  el.dataset.active = String(active); el.dataset.no = emergencyNo();
  el.hidden = !active;
  el.innerHTML = active ? `${ICONS[4]}<div><strong>${esc(t('lvl4'))}</strong><p>${esc(t('lvl4_do', { n: emergencyNo() }))}</p><a style="color:inherit" href="tel:${esc(emergencyNo())}">${esc(emergencyNo())}</a></div>` : '';
}
function bindSym() {
  const out = $('symOut');
  out.addEventListener('change', e => {
    const c = S.check, el = e.target;
    if (el.type === 'radio') {
      if (el.name.startsWith('x_')) c.ext[el.name.slice(2)] = el.value; else c.answers[el.name] = el.value;
      c.saved = false;
      if (EMERGENCY.includes(el.name)) renderEmergencyNow();
      const fs = el.closest('.yn'); if (fs && !fs.querySelector('[data-clear]')) fs.insertAdjacentHTML('beforeend', `<button type="button" class="small" data-clear="${esc(el.name)}">${esc(t('ans_clear'))}</button>`);
    } else if (el.id && el.id.startsWith('x_')) {
      const k = el.id.slice(2), v = el.value;
      if (v === '') delete c.ext[k]; else c.ext[k] = k === 'freq' || k === 'pain' ? Number(v) : v.slice(0, 2000);
      c.saved = false;
    }
  });
  out.addEventListener('input', e => { const el = e.target; if (el.tagName === 'TEXTAREA') { const k = el.id.slice(2); if (el.value) S.check.ext[k] = el.value.slice(0, 2000); else delete S.check.ext[k]; S.check.saved = false; } });
  out.addEventListener('click', e => {
    const b = e.target.closest('[data-clear]'); if (!b) return;
    const k = b.dataset.clear, c = S.check;
    if (k.startsWith('x_')) delete c.ext[k.slice(2)]; else delete c.answers[k];
    c.saved = false; if (EMERGENCY.includes(k)) renderEmergencyNow();
    b.closest('.yn').querySelectorAll('input').forEach(i => { i.checked = false; });
    const fs = b.closest('fieldset'); b.remove(); fs.querySelector('input').focus();
  });
}

// ---------- rezultat ----------
function colorInput(c) {
  if (c.mode === 'nophoto') return c.manualColor ? { source: 'opis', grade: null, cats: [c.manualColor], mainCats: [c.manualColor], onlyBrown: c.manualColor === 'smeda', sus: isSus(c.manualColor) } : { source: 'nema', cats: [] };
  // G-01: fotografija postoji, a nijedno područje nije označeno: to je "foto bez mjerenja", ne "bez fotografije".
  if (c.src && (!c.analysis || !c.analysis.regions.length)) return { source: 'foto', grade: 'nedovoljan', coverage: 'nema', confirmed: 0, marked: 0, cats: [], mainCats: [], onlyBrown: false, sus: false, excludedSus: [] };
  const a = c.analysis; if (!a || !a.regions.length) return { source: 'nema', cats: [] };
  const s = a.summary;
  const g = geoNow(c);
  return { source: 'foto', grade: s.grade, coverage: s.coverage, confirmed: s.confirmed, unconfirmed: s.unconfirmed, excluded: s.excluded, excludedSus: s.excludedSus, marked: s.total - s.excluded,
    cats: s.grade === 'nedovoljan' ? [] : s.cats, mainCats: s.mainCats, onlyBrown: s.onlyBrown, sus: s.sus,
    geo: g ? { photoPct: g.photoPct, overlapPct: g.overlapPct, objectPct: g.object ? g.object.coveredPct : null } : null };
}
function reasonText(r) {
  const p = { ...(r.p || {}) };
  if (p.q) p.q = t(p.q);
  if (r.k === 'x_bristol') p.m = t('bm' + p.t);
  return t(r.k, p);
}
function currentDecision() {
  const c = S.check;
  return decide({ age: S.settings.age, color: colorInput(c), bristol: c.bristol, answers: c.answers, ext: c.ext });
}
function resultText(d) {
  const c = S.check, ci = colorInput(c);
  const head = d.level == null ? t('lvlnull') + '. ' + t('kind_' + d.kind) : d.level === 0 ? t('lvl0') + '. ' + t('kind_' + d.kind) : t('lvl' + d.level) + '. ' + t('lvl' + d.level + '_do', { n: emergencyNo() });
  const col = colorLine(c, ci);
  return [head, d.provisional ? t('res_provisional') : '', ...d.reasons.map(reasonText), t('res_sec_color') + ': ' + col, qualityLine(ci), coverageLine(ci), c.bristol ? t('res_bristol', { n: c.bristol, d: t('b' + c.bristol) }) : '', ...d.notes.map(k => t(k))].filter(Boolean).join(' ');
}
function colorLine(c, ci) {
  if (ci.source === 'nema') return t('res_color_none');
  if (ci.source === 'opis') return t('res_color_manual', { list: ci.cats.map(k => t('cat_' + k)).join(', ') });
  if (ci.coverage === 'nema' && !(ci.marked > 0)) return t(ci.excluded > 0 ? 'res_color_allexcluded' : 'res_color_noregion');
  if (ci.grade === 'nedovoljan') return t('res_color_refused');
  return t('res_color_measured', { list: ci.cats.map(k => t('cat_' + k)).join(', ') });
}
const qualityLine = ci => ci.source !== 'foto' ? t('res_quality_na') : t('quality_title') + ': ' + t('q_' + ci.grade) + '.';
const coverageLine = ci => ci.source !== 'foto' ? t('res_coverage_na') : t('cov_title') + ': ' + t('cov_' + ci.coverage) + '. ' + (ci.coverage === 'nema' && !(ci.marked > 0) ? '' : t('cov_detail', { c: ci.confirmed || 0, u: ci.unconfirmed || 0, e: ci.excluded || 0 }))
  + (ci.geo && ci.geo.photoPct ? ' ' + t('geo_photo_short', { p: fmt1(ci.geo.photoPct) }) + (ci.geo.objectPct != null ? ' ' + t('geo_object_short', { p: fmt1(ci.geo.objectPct) }) : '') : '');
function renderResult() {
  const c = S.check, d = currentDecision(); S.lastDecision = d;
  const ci = colorInput(c);
  const lvlClass = d.level == null ? 'Ln' : 'L' + d.level;
  const word = d.level == null ? t('lvlnull') : t('lvl' + d.level);
  const doText = d.level == null || d.level === 0 ? t('kind_' + d.kind) : t('lvl' + d.level + '_do', { n: emergencyNo() });
  const canSave = c.mode !== 'demo' && S.settings.diary;
  $('resOut').innerHTML = `
    <div class="verdict ${lvlClass}" role="status">${d.level == null ? ICONS.n : ICONS[d.level]}<div><div class="lv">${esc(word)}</div><p class="do">${esc(doText)}</p>
      ${d.level === 4 ? `<p class="do"><a href="tel:${esc(emergencyNo())}" style="color:inherit;font-size:1.4em">${esc(emergencyNo())}</a></p>` : ''}</div></div>
    ${d.provisional ? `<p><span class="prov">${esc(t('res_provisional'))}</span> ${esc(t('res_missing', { n: d.missing.length }))} <button type="button" id="goSym">${esc(t('res_go_sym'))}</button></p>` : ''}
    <div class="rsec" id="rHealth"><h3>${esc(t('res_sec_health'))}</h3>${d.reasons.length ? `<ul class="reasons">${d.reasons.map(r => `<li>${esc(reasonText(r))}</li>`).join('')}</ul>` : `<p>${esc(t('kind_' + (d.kind || 'nema')))}</p>`}
      <p>${esc(c.bristol ? t('res_bristol', { n: c.bristol, d: t('b' + c.bristol) }) : t('res_bristol_none'))}</p></div>
    <div class="rsec" id="rColor"><h3>${esc(t('res_sec_color'))}</h3><p>${esc(colorLine(c, ci))}</p>${ci.source !== 'nema' ? `<p class="small">${esc(t('res_color_note'))}</p>` : ''}</div>
    <div class="rsec" id="rQuality"><h3>${esc(t('res_sec_quality'))}</h3><p>${esc(ci.source === 'foto' ? t('q_' + ci.grade) : t('res_quality_na'))}</p></div>
    <div class="rsec" id="rCoverage"><h3>${esc(t('res_sec_coverage'))}</h3><p>${esc(ci.source === 'foto' ? coverageLine(ci) : t('res_coverage_na'))}</p>${ci.source === 'foto' && ci.coverage !== 'dovoljna' ? `<p class="small">${esc(t('cov_rec'))}</p>` : ''}</div>
    <div class="rsec"><h3>${esc(t('res_sec_notes'))}</h3><ul class="reasons">${d.notes.map(k => `<li>${esc(t(k))}</li>`).join('')}</ul></div>
    <div class="row">
      <button type="button" id="speak">${esc(t('btn_speak'))}</button>
      <button type="button" id="saveBtn" class="pri" ${!canSave || c.saved || c.saving ? 'disabled' : ''}>${esc(c.saved ? t('btn_saved') : t('btn_save'))}</button>
    </div>
    <p class="small" id="saveMsg">${esc(c.mode === 'demo' ? t('save_demo') : !S.settings.diary ? t('save_off') : !S.store.persistent ? t('save_memory') : '')}</p>`;
  if (d.level === 4) { try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) { /* */ } }
}
async function saveCheck() {
  const c = S.check; if (!c || c.saved || c.saving || c.mode === 'demo' || !S.settings.diary) return;
  const d = currentDecision();
  c.saving = true; $('saveBtn').disabled = true;
  const now = c.entryTs ?? Date.now(), ci = colorInput(c);
  let e = sanitizeEntry({ id: c.entryId, ts: now, date: localDate(now), time: localTime(now), source: c.mode === 'nophoto' ? 'bez-fotografije' : 'provjera',
    color: { source: ci.source, grade: ci.grade || null, coverage: ci.coverage || null, confirmed: ci.confirmed || 0, cats: ci.cats, geo: ci.geo || null,
      regions: (c.analysis && c.mode !== 'nophoto' ? c.analysis.regions.filter(r => r.ok && r.stool !== 'ne') : []).map(r => ({ cat: r.cat, grade: r.grade, hex: hex(r.corr), lab: r.lab, stool: r.stool })) },
    bristol: c.bristol, answers: c.answers, ext: c.ext, level: d.level, kind: d.kind,
    algo: currentAlgo(), created: (S.entries.find(x => x.id === c.entryId) || {}).created || currentAlgo() });
  try {
    // 2.0.5: ponovno čuvanje iste provjere zadržava orig, history, created i oznaku izmjene postojećeg zapisa.
    let prev = S.entries.find(x => x.id === e.id) || null;
    if (S.store.getEntry) { try { prev = (await S.store.getEntry(e.id)) || prev; } catch (x) { /* koristi se kopija u memoriji */ } }
    e = mergeResave(prev, e);
    // 2.1.0: prvo čuvanje očekuje da zapis ne postoji; ponovno čuvanje očekuje zapis onakav kakav je ovaj tab
    // zadnji put sačuvao. Ako ga je drugi tab u međuvremenu izmijenio ili obrisao, ništa se ne upisuje.
    if (S.store.putIf) {
      const r = await S.store.putIf(e, c.savedFpId === e.id ? (c.savedFp ?? null) : null);
      if (!r.ok) { if (S.check === c && $('saveMsg')) $('saveMsg').textContent = t(r.reason === 'deleted' ? 'conflict_check_deleted' : 'conflict_check'); try { S.entries = await S.store.all(); } catch (x) { /* */ } return; }
    } else await S.store.put(e);
    c.savedFp = entryFingerprint(e); c.savedFpId = e.id;
    const i = S.entries.findIndex(x => x.id === e.id);
    if (i < 0) S.entries.push(e); else S.entries[i] = e;
    c.saved = true; c.entryTs = now;
    if (S.check === c && c.step === 4) { renderResult(); live(t('btn_saved')); $('saveBtn').focus(); }
  } catch (err) {
    if (S.check === c && $('saveMsg')) $('saveMsg').textContent = t('save_err', { e: err.message });
  } finally {
    c.saving = false;
    if (S.check === c && $('saveBtn')) $('saveBtn').disabled = c.saved || !S.settings.diary;
  }
}

// ---------- čitanje naglas ----------
let speechSession = null;
function finishSpeech(session) {
  if (speechSession !== session) return;
  speechSession = null;
  if (session?.button) {
    delete session.button.dataset.on;
    session.button.textContent = t('btn_speak');
  }
}
function stopSpeech() {
  finishSpeech(speechSession);
  try { window.speechSynthesis?.cancel(); } catch (e) { /* API may be exposed without a working backend. */ }
}
function speak(text, msgEl, button = null) {
  stopSpeech();
  const message = key => {
    if (msgEl) msgEl.textContent = t(key);
    live(t(key));
  };
  let session = null;
  try {
    const synth = window.speechSynthesis, Utterance = window.SpeechSynthesisUtterance;
    if (typeof Utterance !== 'function' || typeof synth?.speak !== 'function' || typeof synth?.getVoices !== 'function') {
      message('speak_none');
      return false;
    }
    const u = new Utterance(text);
    const L = locale();
    const v = synth.getVoices().find(v => L.voice.test(v.lang));
    if (v) { u.voice = v; u.lang = v.lang; }
    else { u.lang = L.voiceLang; if (msgEl) msgEl.textContent = t('speak_novoice'); }
    u.rate = 0.95;
    session = { button, utterance: u };
    speechSession = session;
    u.onend = () => finishSpeech(session);
    u.onerror = () => {
      if (speechSession !== session) return; // Ignore events from a cancelled or replaced utterance.
      finishSpeech(session);
      message('speak_failed');
    };
    if (button) { button.dataset.on = '1'; button.textContent = t('btn_stop_speak'); }
    synth.speak(u);
    return speechSession === session;
  } catch (e) {
    if (session) finishSpeech(session);
    message('speak_failed');
    return false;
  }
}

// ---------- istorija ----------
function entryColor(e) { return e.color.cats.length ? e.color.cats.map(k => t('cat_' + k)).join(' + ') : '—'; }
function entrySyms(e) { return SYMPTOMS.filter(s => hasSymptom(e, s)).map(s => t('sym_' + s)).join(', '); }
function renderIst() {
  const out = $('istOut');
  if (!S.settings.diary && !S.entries.length) {
    out.innerHTML = `<p><strong>${esc(t('ist_off'))}</strong></p><button type="button" class="pri" id="istEnable">${esc(t('ist_enable'))}</button>`;
    return;
  }
  const f = S.ist.f;
  const recent = S.entries.filter(e => e.date >= addDays(localDate(), -13));
  const alerts = repeatAlerts(recent);
  out.innerHTML = `
    ${alerts.map(c => `<p class="banner">${esc(t('ist_repeat', { c: t('cat_' + c) }))}</p>`).join('')}
    <div class="row"><button type="button" id="istNew">${esc(t('ist_add'))}</button></div>
    <fieldset class="filters" style="border:0;padding:0"><legend class="sr-only">${esc(t('ist_filters'))}</legend>
      <label class="field"><span>${esc(t('f_from'))}</span><input type="date" id="fFrom" value="${esc(f.from || '')}"></label>
      <label class="field"><span>${esc(t('f_to'))}</span><input type="date" id="fTo" value="${esc(f.to || '')}"></label>
      <label class="field"><span>${esc(t('f_color'))}</span><select id="fColor"><option value="">${esc(t('f_all'))}</option>${CAT_KEYS.map(k => `<option value="${k}" ${f.color === k ? 'selected' : ''}>${esc(t('cat_' + k))}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('f_bristol'))}</span><select id="fBristol"><option value="">${esc(t('f_all'))}</option>${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${String(f.bristol) === String(n) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('f_symptom'))}</span><select id="fSym"><option value="">${esc(t('f_all'))}</option>${SYMPTOMS.map(s => `<option value="${s}" ${f.symptom === s ? 'selected' : ''}>${esc(t('sym_' + s))}</option>`).join('')}</select></label>
      <button type="button" id="fReset">${esc(t('f_reset'))}</button>
    </fieldset>
    <div class="seg" role="radiogroup" id="istView" aria-label="${esc(t('view_label'))}">
      <button role="radio" data-v="table" aria-checked="${S.ist.view === 'table'}" tabindex="${S.ist.view === 'table' ? 0 : -1}">${esc(t('view_table'))}</button>
      <button role="radio" data-v="cal" aria-checked="${S.ist.view === 'cal'}" tabindex="${S.ist.view === 'cal' ? 0 : -1}">${esc(t('view_cal'))}</button>
    </div>
    <div id="istList"></div>`;
  segGroup($('istView'), b => { S.ist.view = b.dataset.v; renderIstList(); });
  renderIstList();
}
function renderIstList() {
  const box = $('istList'); if (!box) return;
  const list = filterEntries(S.entries, S.ist.f);
  if (S.ist.view === 'cal') { box.innerHTML = calendarHtml(); return; }
  if (!S.entries.length) { box.innerHTML = `<p>${esc(t('ist_empty'))}</p>`; return; }
  const H = ['th_date', 'th_time', 'th_color', 'th_quality', 'th_bristol', 'th_level', 'th_sym', 'th_actions'].map(t);
  const td = (i, v) => `<td data-l="${esc(H[i])}">${v}</td>`;
  box.innerHTML = `<p class="small" role="status">${esc(t('ist_count', { n: list.length, m: S.entries.length }))}</p>
    <div class="tablewrap"><table class="stack"><thead><tr>${H.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>
    ${list.map(e => `<tr>${td(0, esc(fmtDate(e.date)))}${td(1, esc(e.time))}${td(2, esc(entryColor(e)) + (e.edited ? ` <span class="small">(${esc(t('edited_mark'))})</span>` : ''))}${td(3, e.color.source === 'foto' && e.color.grade ? qbadge(e.color.grade) + (e.color.coverage ? ` <span class="small">${esc(t('rp_cov', { c: t('cov_' + e.color.coverage) }))}</span>` : '') : '')}${td(4, esc(e.bristol ?? '—'))}${td(5, lvTag(e.level) + (e.history && e.history.length ? ` <span class="small">(${esc(t('migr_mark'))})</span>` : ''))}${td(6, esc(entrySyms(e)))}${td(7, `<div class="row"><button type="button" data-edit="${esc(e.id)}">${esc(t('btn_edit'))}</button><button type="button" class="danger" data-delete="${esc(e.id)}">${esc(t('btn_delete'))}</button></div>`)}</tr>`).join('')}
    </tbody></table></div>`;
}
function calendarHtml() {
  const today = localDate();
  const [y, m] = (S.ist.month || today.slice(0, 7)).split('-').map(Number);
  const months = t('months').split(','), wd = t('weekdays').split(',');
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7;
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<div class="empty" aria-hidden="true"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const es = S.entries.filter(e => e.date === ds), warn = es.some(e => e.level >= 3);
    const bt = [...new Set(es.map(e => e.bristol).filter(Boolean))].map(b => 'T' + b).join(' ');
    const label = t('cal_day', { d: fmtDate(ds), n: es.length }) + (warn ? ', ' + t('cal_warn') : '');
    cells += `<button type="button" class="${es.length ? 'has' : ''} ${warn ? 'warn' : ''}" data-day="${ds}" aria-label="${esc(label)}" ${ds === today ? 'aria-current="date"' : ''}><span class="d">${d}</span><span class="n">${es.length ? esc(es.length + '× ' + bt) : ''}</span></button>`;
  }
  return `<div class="calhead"><button type="button" id="calPrev">← ${esc(t('cal_prev'))}</button><strong aria-live="polite">${esc(months[m - 1])} ${y}</strong><button type="button" id="calNext">${esc(t('cal_next'))} →</button></div>
    <p class="small">${esc(t('cal_legend'))}</p><div class="cal">${wd.map(w => `<div class="wd" aria-hidden="true">${esc(w)}</div>`).join('')}${cells}</div>`;
}
function bindIst() {
  const out = $('istOut');
  out.addEventListener('change', e => {
    const id = e.target.id, f = S.ist.f, v = e.target.value;
    const map = { fFrom: 'from', fTo: 'to', fColor: 'color', fBristol: 'bristol', fSym: 'symptom' };
    if (map[id]) { if (v) f[map[id]] = v; else delete f[map[id]]; renderIstList(); }
  });
  out.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'istEnable') { S.settings.diary = true; await saveSettings(); applySettings(); renderIst(); return; }
    if (b.id === 'istNew') { startCheck('nophoto'); return; }
    if (b.id === 'fReset') { S.ist.f = {}; renderIst(); return; }
    if (b.id === 'calPrev' || b.id === 'calNext') {
      const [y, m] = (S.ist.month || localDate().slice(0, 7)).split('-').map(Number);
      const d = new Date(y, m - 1 + (b.id === 'calNext' ? 1 : -1), 1);
      S.ist.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; renderIstList(); $(b.id).focus(); return;
    }
    if (b.dataset.day) { S.ist.f = { from: b.dataset.day, to: b.dataset.day }; S.ist.view = 'table'; renderIst(); return; }
    if (b.dataset.edit) { openEdit(S.entries.find(x => x.id === b.dataset.edit)); return; }
    if (b.dataset.delete) {
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = t('btn_delete_confirm'); setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t('btn_delete'); } }, 6000); return; }
      const id = b.dataset.delete;
      try { await S.store.del(id); } catch (err) { live(t('del_err', { e: err && err.message || err })); delete b.dataset.armed; b.textContent = t('btn_delete'); return; }
      S.entries = S.entries.filter(x => x.id !== id);
      // Otvorena provjera koja je bila sačuvana pod ovim id-jem više nije vezana za obrisani zapis.
      if (S.check && S.check.entryId === id) { S.check.entryId = newId(); S.check.entryTs = null; S.check.saved = false; S.check.savedFp = null; }
      live(t('deleted')); renderIst();
    }
  });
}
const lvName = (l, k) => l == null ? t('lvlnull') : t('lvl' + l);
const algoName = a => !a ? t('algo_unknown') : a.rules === '1.x' ? t('algo_v1') : a.rules || (a.guess ? t('algo_unknown') + ', ' + a.guess : t('algo_unknown'));
function historyHtml(e) {
  const o = e.orig, h = e.history || [];
  return `<section class="migr" id="eHistory"><h3>${esc(t('migr_title'))}</h3>
    ${o ? `<p>${esc(t('migr_orig', { l: lvName(o.level, o.kind), v: algoName(o.algo) }))}</p>` : ''}
    ${h.length ? `<ul class="reasons">${h.map(x => `<li>${esc(t('migr_change', { d: fmtDateTime(new Date(x.at)), from: lvName(x.from.level), to: lvName(x.to.level), v: x.to.rules || '—' }))}</li>`).join('')}</ul>` : `<p>${esc(t('migr_none'))}</p>`}</section>`;
}
function openEdit(e) {
  if (!e) return;
  const dlg = $('dlg'); $('dlgTitle').textContent = t('edit_title');
  const yn = k => ansGroup('x_' + k, e.ext[k], t('ext_' + k));
  $('dlgBody').innerHTML = `<div class="extgrid">
    <label class="field"><span>${esc(t('edit_date'))}</span><input type="date" id="eDate" value="${esc(e.date)}" required></label>
    <label class="field"><span>${esc(t('edit_time'))}</span><input type="time" id="eTime" value="${esc(e.time)}" required></label>
    <label class="field"><span>${esc(t('edit_color'))}</span><select id="eColor"><option value="">${esc(entryColor(e))}</option>${CAT_KEYS.filter(k => k !== 'plava').map(k => `<option value="${k}">${esc(t('cat_' + k))}</option>`).join('')}</select><span class="small">${esc(t('edit_color_note'))}</span></label>
    <label class="field"><span>${esc(t('edit_bristol'))}</span><select id="eBristol"><option value="">—</option>${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${e.bristol === n ? 'selected' : ''}>${n}: ${esc(t('b' + n))}</option>`).join('')}</select></label>
    <label class="field"><span>${esc(t('ext_freq'))}</span><input type="number" min="0" max="50" id="eFreq" value="${e.ext.freq ?? ''}"></label>
    <label class="field"><span>${esc(t('ext_pain'))}</span><select id="ePain"><option value="">${esc(t('pain_none'))}</option>${Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${e.ext.pain === i ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
    <label class="field"><span>${esc(t('ext_duration'))}</span><select id="eDur"><option value="">${esc(t('d_none'))}</option>${DURATIONS.map(d => `<option value="${d}" ${e.ext.duration === d ? 'selected' : ''}>${esc(t(d))}</option>`).join('')}</select></label></div>
    ${['mucus', 'float', 'oily', 'odor', 'strain', 'bloat', 'incomplete', 'urgency', 'weightloss'].map(yn).join('')}
    ${['diet', 'meds', 'notes'].map(k => `<label class="field"><span>${esc(t('ext_' + k))}</span><textarea id="e_${k}" maxlength="2000">${esc(e.ext[k] || '')}</textarea></label>`).join('')}
    ${historyHtml(e)}`;
  dlg._entry = e;
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  $('eDate').focus();
}
async function showConflict(key) {
  let m = $('dlgMsg');
  if (!m) { m = document.createElement('p'); m.id = 'dlgMsg'; m.className = 'err'; m.setAttribute('role', 'alert'); $('dlgBody').prepend(m); }
  m.textContent = t(key); live(t(key));
  try { S.entries = await S.store.all(); } catch (x) { /* ostaje kopija u memoriji */ }
  if (!$('p-ist').hidden) renderIstList();
}
function bindDialog() {
  const dlg = $('dlg');
  $('dlgCancel').addEventListener('click', () => dlg.close ? dlg.close() : dlg.removeAttribute('open'));
  $('dlgBody').addEventListener('click', e => { const b = e.target.closest('[data-clear]'); if (b) { b.closest('.yn').querySelectorAll('input').forEach(i => { i.checked = false; }); b.remove(); } });
  $('dlgForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const e = dlg._entry; if (!e) return;
    const ext = {};
    const fr = $('eFreq').value, pn = $('ePain').value, du = $('eDur').value;
    if (fr !== '') ext.freq = Number(fr); if (pn !== '') ext.pain = Number(pn); if (du) ext.duration = du;
    for (const k of ['mucus', 'float', 'oily', 'odor', 'strain', 'bloat', 'incomplete', 'urgency', 'weightloss']) { const r = $('dlgBody').querySelector(`input[name="x_${k}"]:checked`); if (r) ext[k] = r.value; }
    for (const k of ['diet', 'meds', 'notes']) { const v = $('e_' + k).value; if (v) ext[k] = v; }
    const col = $('eColor').value;
    const color = col ? { source: 'opis', grade: null, cats: [col], regions: [] } : e.color;
    const bristol = $('eBristol').value ? Number($('eBristol').value) : null;
    const d = entryDecision({ ...e, color, bristol, ext }, S.settings.age);
    const history = (e.history || []).slice();
    if (d.level !== e.level || d.kind !== e.kind) history.push({ at: Date.now(), from: { level: e.level, kind: e.kind, rules: e.algo && e.algo.rules }, to: { level: d.level, kind: d.kind, rules: currentAlgo().rules }, why: 'izmjena' });
    const upd = sanitizeEntry({ ...e, date: $('eDate').value, time: $('eTime').value, color, bristol, ext, level: d.level, kind: d.kind, edited: true, algo: currentAlgo(), history });
    // 2.1.0: uslovni upis. Ako je drugi tab u međuvremenu izmijenio ili obrisao ovaj zapis, ništa se ne upisuje,
    // dijalog ostaje otvoren (unos se ne gubi) i korisnik dobija poruku; lista se ponovo učitava iz baze.
    let r;
    try { r = S.store.putIf ? await S.store.putIf(upd, entryFingerprint(e)) : (await S.store.put(upd), { ok: true }); } catch (err) { live(t('save_err', { e: err && err.message || err })); return; }
    if (!r.ok) { await showConflict(r.reason === 'deleted' ? 'conflict_deleted' : 'conflict_changed'); return; }
    if (S.check && S.check.entryId === upd.id) { S.check.savedFp = entryFingerprint(upd); S.check.savedFpId = upd.id; }
    S.entries = S.entries.map(x => x.id === upd.id ? upd : x);
    dlg.close ? dlg.close() : dlg.removeAttribute('open');
    live(t('saved_edit')); renderIst();
  });
}

// ---------- statistika ----------
function hbars(rows) {
  const max = Math.max(1, ...rows.map(r => r[1])), tot = rows.reduce((a, r) => a + r[1], 0) || 1;
  return `<div class="hbars">${rows.map(([l, n]) => `<div class="hbar"><span>${esc(l)}</span><i aria-hidden="true"><b style="width:${(n / max * 100).toFixed(1)}%"></b></i><strong>${esc(t('stat_count', { n, p: Math.round(n / tot * 100) }))}</strong></div>`).join('')}</div>`;
}
function renderStat() {
  const st = stats(S.entries, S.statP), out = $('statOut');
  if (!st.n) { out.innerHTML = `<p>${esc(t('stat_empty'))}</p>`; return; }
  const maxF = Math.max(1, ...st.perDay.map(d => d.count));
  out.innerHTML = `<p>${esc(t('stat_n', { n: st.n, a: fmtDate(st.from), b: fmtDate(st.to) }))}</p>
    <div class="card"><h3>${esc(t('stat_freq'))}</h3><p class="small">${esc(t('stat_freq_help'))}</p>
      <div class="vbars" role="list">${st.perDay.map(d => `<div role="listitem" aria-label="${esc(fmtDate(d.date) + ': ' + d.count)}" title="${esc(fmtDate(d.date) + ': ' + d.count)}">${d.count && S.statP <= 30 ? `<span>${d.count}</span>` : ''}<b style="height:${(d.count / maxF * 100).toFixed(1)}%"></b></div>`).join('')}</div>
      <div class="vlabels"><span>${esc(fmtDate(st.from))}</span><span>${esc(fmtDate(st.to))}</span></div></div>
    <div class="card"><h3>${esc(t('stat_bristol'))}</h3>${hbars(st.bristol.map((n, i) => [`${t('sh_type', { n: i + 1 })}: ${t('b' + (i + 1))}`, n]))}</div>
    <div class="card"><h3>${esc(t('stat_sym'))}</h3>${hbars(SYMPTOMS.map(s => [t('sym_' + s), st.symptoms[s]]))}
      ${st.pain ? `<p>${esc(t('stat_pain', { max: st.pain.max, avg: fmt1(st.pain.avg), n: st.pain.n }))}</p>` : ''}</div>
    <div class="card"><h3>${esc(t('stat_colors'))}</h3>${Object.keys(st.colors).length ? hbars(Object.entries(st.colors).map(([k, n]) => [t('cat_' + k), n])) : `<p>${esc(t('rp_none'))}</p>`}</div>`;
}

// ---------- izvještaji, izvoz, uvoz ----------
function repRange() {
  const to = $('repTo').value || localDate(), from = $('repFrom').value || addDays(to, -(S.repP - 1));
  return from <= to ? [from, to] : [to, from];
}
function renderRep() {
  if (!$('repTo').value) { $('repTo').value = localDate(); $('repFrom').value = addDays(localDate(), -(S.repP - 1)); }
  const [from, to] = repRange();
  const B = reportBlocks(buildReport(S.entries, from, to));
  $('repOut').innerHTML = B.map(b => b.type === 'title' ? `<h3>${esc(b.s)}</h3>` : b.type === 'h' ? `<h4>${esc(b.s)}</h4>` : b.type === 'li' ? `<p>• ${esc(b.s)}</p>` : b.type === 'note' ? `<p class="note">${esc(b.s)}</p>`
    : b.type === 'table' ? `<div class="tablewrap"><table class="stack"><thead><tr>${b.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(b.head[i])}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p>${esc(b.s)}</p>`).join('');
  return B;
}
let dlCap;
async function saveFile(name, data, msgEl) {
  msgEl.textContent = t('dl_working');
  const inArtifact = !!(window.claude && typeof window.claude.use === 'function');
  if (inArtifact) {
    try {
      if (dlCap === undefined) dlCap = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 8000))]);
      if (!dlCap) { msgEl.textContent = t('dl_unavailable'); return; }
      await dlCap.save({ filename: name, data });
      msgEl.textContent = t('dl_ok', { f: name });
    } catch (e) { msgEl.textContent = e && e.code === 'declined' ? t('dl_declined') : t('dl_unavailable'); }
    return;
  }
  const blob = data instanceof Blob ? data : new Blob([data], { type: name.endsWith('.csv') ? 'text/csv' : name.endsWith('.pdf') ? 'application/pdf' : 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  msgEl.textContent = t('dl_ok', { f: name });
}
const stamp = () => localDate().replace(/-/g, '');
function bindRep() {
  segGroup($('repPeriod'), b => { S.repP = Number(b.dataset.p); $('repTo').value = localDate(); $('repFrom').value = addDays(localDate(), -(S.repP - 1)); renderRep(); });
  for (const id of ['repFrom', 'repTo']) $(id).addEventListener('change', renderRep);
  $('bPdf').addEventListener('click', async () => { const B = renderRep(); try { await saveFile(`${t('fn_report')}-${stamp()}.pdf`, await blocksToPdf(B), $('repMsg')); } catch (e) { $('repMsg').textContent = t('err_generic', { e: e.message }); } });
  $('bCsv').addEventListener('click', () => { const [f, to] = repRange(); saveFile(`${t('fn_diary')}-${stamp()}.csv`, toCSV(filterEntries(S.entries, { from: f, to }).reverse(), t, { sep: locale().csvSep, dec: locale().dec }), $('repMsg')); });
  $('bJson').addEventListener('click', () => saveFile(`${t('fn_diary')}-${stamp()}.json`, toJSON(S.entries), $('repMsg')));
  $('bCopy').addEventListener('click', async () => { const B = renderRep(); try { await navigator.clipboard.writeText(blocksToText(B)); $('repMsg').textContent = t('copied'); } catch (e) { $('repMsg').textContent = t('copy_fail'); } });
  $('backupForm').addEventListener('submit', async ev => {
    ev.preventDefault(); const m = $('bakMsg'), p1 = $('pw1').value, p2 = $('pw2').value;
    if (!cryptoAvailable()) { m.textContent = t('crypto_none'); return; }
    if (p1.length < 8) { m.textContent = t('pw_short'); return; }
    if (p1 !== p2) { m.textContent = t('pw_mismatch'); return; }
    m.textContent = t('dl_working');
    try { const enc = await encryptBackup(toJSON(S.entries), p1); $('pw1').value = $('pw2').value = ''; await saveFile(`${t('fn_backup')}-${stamp()}.json`, enc, m); }
    catch (e) { m.textContent = t('err_generic', { e: e.message }); }
  });
  let pendingEnc = null;
  $('impFile').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    const m = $('bakMsg');
    if (!S.settings.diary) { m.textContent = t('imp_need_diary'); return; }
    if (f.size > 20 * 1024 * 1024) { m.textContent = t('imp_too_big', { mb: 20 }); return; } // G-11
    const r = parseImport(await f.text());
    if (r.encrypted) { pendingEnc = r.payload; $('impPwForm').hidden = false; $('impPw').focus(); return; }
    if (!r.ok) { m.textContent = t(r.error); return; }
    await importEntries(r, m);
  });
  $('impPwForm').addEventListener('submit', async ev => {
    ev.preventDefault(); const m = $('bakMsg');
    if (!cryptoAvailable()) { m.textContent = t('crypto_none'); return; }
    try { const txt = await decryptBackup(pendingEnc, $('impPw').value); const r = parseImport(txt); if (!r.ok) { m.textContent = t(r.error); return; } await importEntries(r, m); $('impPwForm').hidden = true; pendingEnc = null; }
    catch (e) { m.textContent = t('imp_decrypt'); }
    $('impPw').value = '';
  });
}
async function importEntries(r, m) {
  // 2.1.1: postojanje zapisa se ne provjerava prema listi u memoriji ovog taba (može biti zastarjela), nego u
  // bazi, u istoj transakciji u kojoj se upisuje (store.importNew). Postojeći zapis se nikad ne prepisuje.
  const known = new Set(S.entries.map(e => e.id)), recomputed = new Map(), list = []; let dKnown = 0;
  for (const e0 of r.entries) {
    if (known.has(e0.id)) { dKnown++; continue; } // i duplikat unutar istog fajla: važi prvi
    // G-05: preporuka se računa ponovo iz sačuvanih podataka, ne uzima se iz fajla.
    const { entry: e, changed } = recomputeEntry(e0, S.settings.age);
    recomputed.set(e.id, changed); known.add(e.id); list.push(e);
  }
  let res;
  try { res = await S.store.importNew(list); } catch (err) { m.textContent = t('save_err', { e: err && err.message || err }); return; }
  const rc = res.added.filter(e => recomputed.get(e.id)).length;
  try { S.entries = await S.store.all(); } catch (e) { S.entries.push(...res.added); }
  m.textContent = t('imp_ok', { n: res.added.length, d: dKnown + res.existing, b: r.bad, f: r.fixedDates || 0, r: rc }) + (res.existing ? ' ' + t('imp_conflict') : '') + (r.truncated ? ' ' + t('imp_truncated', { n: r.truncated }) : '');
}

// ---------- podešavanja ----------
function bindSettings() {
  $('sLang').innerHTML = LANGS.map(l => `<option value="${l.code}" ${l.complete ? '' : 'disabled'}>${esc(l.name)}${l.complete ? '' : ' (' + esc(t('lang_soon')) + ')'}</option>`).join('');
  const upd = async (k, v) => {
    S.settings[k] = v; await saveSettings(); applySettings(); if (S.check && !$('flow').hidden) renderStep(false);
    // 2.1.0: promjena jezika ponovo iscrtava i dinamičke dijelove (demo lista, otvorena kartica).
    if (k === 'lang') { const open = TABS.find(n => !$('p-' + n).hidden); if (open && open !== 'nova') showTab(open, false); }
  };
  $('sLang').addEventListener('change', e => upd('lang', e.target.value));
  $('sTheme').addEventListener('change', e => upd('theme', e.target.value));
  $('sText').addEventListener('input', e => { $('sTextOut').textContent = t('set_text_val', { v: e.target.value }); document.documentElement.style.setProperty('--fs', e.target.value + '%'); });
  $('sText').addEventListener('change', e => upd('text', Number(e.target.value)));
  $('sContrast').addEventListener('change', e => upd('contrast', e.target.checked));
  $('sAge').addEventListener('change', e => upd('age', e.target.value));
  $('sDiary').addEventListener('change', e => upd('diary', e.target.checked));
  $('sDev').addEventListener('change', e => upd('dev', e.target.checked));
  // 2.1.1: izbor države u Podešavanjima ili u traci je izričita potvrda.
  for (const id of ['sCountry', 'sosCountry']) $(id).addEventListener('change', async e => { S.settings.countryOk = true; await upd('country', Number(e.target.value)); });
  $('countryOk').addEventListener('click', async () => {
    S.settings.countryOk = true; await upd('country', Number($('countryAskSel').value));
    const c = COUNTRIES[S.settings.country]; live(t('country_ok_done', { c: t('country_' + c[0]), n: c[1] }));
  });
  $('sVoiceTest').addEventListener('click', () => { $('sVoiceMsg').textContent = ''; speak(t('voice_sample'), $('sVoiceMsg')); });
  $('delForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    if ($('delWord').value.trim() !== t('del_word')) { $('delMsg').textContent = t('del_wrong'); return; }
    if (S.check) restart(false); // G-10: aktivna provjera se briše iz memorije i sa ekrana
    await wipeEverything(S.store);
    const r = await openStore(); S.store = r.store; S.entries = []; S.settings = { ...DEF };
    $('delWord').value = ''; applySettings(); $('delMsg').textContent = t('del_done'); live(t('del_done'));
  });
}

// ---------- PWA ----------
async function initPWA() {
  const info = $('pwaInfo'); let userAskedReload = false;
  let framed = true; try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (!('serviceWorker' in navigator) || framed || !/^https:|^http:\/\/(localhost|127\.0\.0\.1)/.test(location.href)) { info.textContent = t('pwa_no'); return; }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    info.textContent = t('pwa_ok');
    const showUpdate = () => {
      const bar = $('pwaBar'); bar.hidden = false;
      bar.innerHTML = `<span>${esc(t('pwa_update'))}</span><button type="button" id="pwaReload">${esc(t('pwa_reload'))}</button>`;
      $('pwaReload').onclick = () => { userAskedReload = true; if (reg.waiting) reg.waiting.postMessage('skipWaiting'); };
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
    reg.addEventListener('updatefound', () => { const nw = reg.installing; nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); }); });
    // G-03: stranica se osvježava samo kad je korisnik kliknuo "Osvježi". Prva aktivacija ne briše započetu provjeru.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (userAskedReload && !reloaded) { reloaded = true; location.reload(); } });
  } catch (e) { info.textContent = t('pwa_no'); }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; });
}

// ---------- demonstracija i razvoj ----------
function renderDemoList() {
  $('demoList').innerHTML = DEMOS.map((d, i) => `<button type="button" data-demo="${i}">${esc(t(PUBLIC_DEMO && d.k === 'demo_black' ? 'cat_crna' : d.k))}</button>`).join('');
}
async function startDemo(i) {
  const d = DEMOS[i];
  startCheck('demo');
  const s = scene({ w: 640, h: 450, ...d.o });
  const cv = document.createElement('canvas'); cv.width = s.img.width; cv.height = s.img.height;
  cv.getContext('2d').putImageData(new ImageData(s.img.data, s.img.width, s.img.height), 0, 0);
  await setImage(cv, new ImageData(new Uint8ClampedArray(s.img.data), s.img.width, s.img.height));
  const c = S.check;
  c.regions.push({ id: c.nextId++, x: s.stoolPoint.x, y: s.stoolPoint.y, r: s.r });
  if (d.two && s.patchPoint) c.regions.push({ id: c.nextId++, x: s.patchPoint.x, y: s.patchPoint.y, r: s.r * 0.6 });
  c.sel = c.regions[c.regions.length - 1].id;
  c.bristol = d.bristol;
  renderStep(true); scheduleAnalysis();
}
async function runDevTests() {
  const out = $('devOut'); out.textContent = t('dev_running');
  await new Promise(r => setTimeout(r, 30));
  const { runAll } = await import('./tests.js');
  const res = await runAll(), pass = res.filter(r => r.pass).length;
  const groups = ['algoritam', 'pravila'].map(k => `<h3>${esc(t('dev_kind_' + k))}</h3><div class="tablewrap"><table class="stack"><thead><tr><th scope="col">${esc(t('dev_th_test'))}</th><th scope="col">${esc(t('dev_th_result'))}</th></tr></thead><tbody>${res.filter(r => r.kind === k).map(r => `<tr><td data-l="${esc(t('dev_th_test'))}">${esc(r.suite)}: ${esc(r.name)}</td><td data-l="${esc(t('dev_th_result'))}">${r.pass ? esc(t('dev_pass')) : esc(t('dev_fail', { e: r.err }))}</td></tr>`).join('')}</tbody></table></div>`).join('');
  out.innerHTML = `<p><strong>${esc(t('dev_result', { p: pass, n: res.length }))}</strong></p><p class="small">${esc(t('dev_not_clinical'))}</p>${groups}`;
}

// ---------- povezivanje ----------
function bindFlow() {
  $('sNew').addEventListener('click', () => startCheck('foto'));
  $('sNoPhoto').addEventListener('click', () => startCheck('nophoto'));
  for (const id of ['sCam', 'sPick', 'fCam', 'fPick', 'fReplace']) $(id).addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; handleFile(f); });
  const dz = $('phEmpty');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); handleFile(e.dataTransfer.files && e.dataTransfer.files[0]); });
  $('demoList').addEventListener('click', e => { const b = e.target.closest('[data-demo]'); if (b) startDemo(Number(b.dataset.demo)); });
  $('back').addEventListener('click', () => goStep(S.check.step - 1));
  $('next').addEventListener('click', () => goStep(S.check.step + 1));
  $('restart').addEventListener('click', restart);
  $('steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) goStep(Number(b.dataset.step)); });
  segGroup(document.querySelector('#phWork .seg'), b => setMode(b.dataset.mode));
  $('zIn').addEventListener('click', () => { const cv = $('cv'); zoomAt(1.3, cv.clientWidth / 2, cv.clientHeight / 2); });
  $('zOut').addEventListener('click', () => { const cv = $('cv'); zoomAt(1 / 1.3, cv.clientWidth / 2, cv.clientHeight / 2); });
  $('zReset').addEventListener('click', () => { fitView(); draw(); });
  $('radius').addEventListener('input', e => {
    $('radiusOut').textContent = t('radius_val', { v: e.target.value });
    const c = S.check; if (!c) return;
    const r = c.regions.find(x => x.id === c.sel); if (r) { r.r = Math.max(3, rPx()); scheduleAnalysis(); }
    draw();
  });
  $('refKind').addEventListener('change', e => { if (S.check) { S.check.refKind = e.target.value; if (S.check.ref) scheduleAnalysis(); renderRegionList(); } });
  const pm = (dx, dy) => () => { const c = S.check; if (!c || !c.src) return; const st = Math.max(3, Math.min(c.iw, c.ih) * 0.03); moveCursor(dx * st, dy * st); };
  $('pUp').addEventListener('click', pm(0, -1)); $('pDown').addEventListener('click', pm(0, 1)); $('pLeft').addEventListener('click', pm(-1, 0)); $('pRight').addEventListener('click', pm(1, 0));
  $('pAdd').addEventListener('click', () => { const c = S.check; if (!c || !c.src) return; const m = c.mode2; if (m !== 'mark') setMode('mark'); addRegionAt(c.cursor); });
  $('pRef').addEventListener('click', () => { const c = S.check; if (!c || !c.src) return; setMode('ref'); addRegionAt(c.cursor); });
  $('regionList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const c = S.check;
    if (b.dataset.del) removeRegion(Number(b.dataset.del));
    else if (b.dataset.sel) { c.sel = Number(b.dataset.sel); const r = c.regions.find(x => x.id === c.sel); if (r) { $('radius').value = clamp(Math.round(r.r / Math.min(c.iw, c.ih) * 200) / 2, 1, 10); $('radiusOut').textContent = t('radius_val', { v: $('radius').value }); } renderRegionList(); draw(); }
  });
  $('refInfo').addEventListener('click', e => { if (e.target.id === 'refDel') { S.check.ref = null; renderRegionList(); draw(); scheduleAnalysis(); } });
  $('segBtn').addEventListener('click', async () => {
    const c = S.check; if (!c || !c.src) return;
    setBusy(t('ph_analyzing'));
    try {
      await c.loadP;
      const res = await analyzer.segment(c.analysis ? c.analysis.wb.gains : null);
      if (!res.ok) { live(t('seg_fail')); $('hint').textContent = t('seg_fail'); return; }
      for (const p of res.points) { const id = c.nextId++; c.regions.push({ id, x: p.x, y: p.y, r: Math.max(3, rPx()) }); c.sel = id; }
      $('hint').textContent = t('seg_done', { n: res.points.length }); live(t('seg_done', { n: res.points.length }));
      draw(); renderRegionList(); scheduleAnalysis();
    } finally { setBusy(''); }
  });
  $('colorOut').addEventListener('click', e => { if (e.target.id === 'kmBtn') runKmeans(); });
  $('polyDone').addEventListener('click', closePoly);
  $('polyUndo').addEventListener('click', () => { const c = S.check; if (!c || c.poly.closed) return; c.poly.pts.pop(); polyInfo(); draw(); });
  $('polyDel').addEventListener('click', () => { const c = S.check; if (!c) return; c.poly = { pts: [], closed: false }; c.saved = false; live(t('poly_deleted')); polyInfo(); draw(); renderGeo(); });
  $('pPoly').addEventListener('click', () => { const c = S.check; if (!c || !c.src) return; if (c.mode2 !== 'poly') setMode('poly'); addPolyPoint(c.cursor); });
  $('ovlBtn').addEventListener('click', () => { const c = S.check; if (!c) return; c.overlay = !c.overlay; $('ovlBtn').setAttribute('aria-pressed', String(c.overlay)); draw(); });
  $('colorOut').addEventListener('change', e => {
    if (e.target.name === 'manualColor') { S.check.manualColor = e.target.value; dropCtxAnswers(false); S.check.saved = false; }
    else if (e.target.name && e.target.name.startsWith('stool_')) setConf(Number(e.target.name.slice(6)), e.target.value);
  });
  $('bris').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (!b) return; const c = S.check; c.bristol = Number(b.dataset.b) || null; c.brisTouched = true; if (!c.bristol || c.bristol < 6) { delete c.answers.s_fever; delete c.answers.s_dehyd; } c.saved = false; renderBris(); $('bris').querySelector(`[data-b="${b.dataset.b}"]`).focus(); });
  $('bris').addEventListener('keydown', e => {
    const all = [...$('bris').querySelectorAll('[role=radio]')], i = all.indexOf(document.activeElement); if (i < 0) return;
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return;
    e.preventDefault(); all[(i + k + all.length) % all.length].click();
  });
  $('resOut').addEventListener('click', e => {
    if (e.target.id === 'goSym') goStep(3);
    if (e.target.id === 'saveBtn') saveCheck();
    if (e.target.id === 'speak') { const b = e.target; if (b.dataset.on) { stopSpeech(); return; } speak(resultText(S.lastDecision), $('saveMsg'), b); }
  });
  segGroup($('statPeriod'), b => { S.statP = Number(b.dataset.p); renderStat(); });
  $('devRun').addEventListener('click', runDevTests);
}

async function boot() {
  applyI18n();
  bindTabs(); bindFlow(); bindCanvas(); bindSym(); bindIst(); bindDialog(); bindRep(); bindSettings();
  renderDemoList();
  if (PUBLIC_DEMO) setupPublicDemo();
  // 2.1.1: javna demonstracija ne otvara IndexedDB (na github.io svi projekti istog vlasnika dijele isto porijeklo).
  const r = PUBLIC_DEMO ? { store: new MemStore(), migrated: 0, country: null } : await openStore();
  S.store = r.store;
  if (!PUBLIC_DEMO) onExternalChange(kind => resetAfterExternalChange(kind));
  let saved; try { saved = await S.store.getMeta('settings'); } catch (e) { saved = null; }
  S.settings = { ...DEF, ...(saved && typeof saved === 'object' ? saved : {}) };
  if (r.country != null && !(saved && 'country' in saved) && COUNTRIES[r.country]) { S.settings.country = r.country; S.settings.countryOk = true; } // izbor iz v1 je bio korisnikov
  if (r.migrated) S.settings.diary = true;
  // 2.0.4: provjera i migracija postojećih zapisa prema aktuelnim pravilima (idempotentno, jedna transakcija).
  S.migration = await migrateStore(S.store, S.settings.age);
  try { S.entries = await S.store.all(); } catch (e) { S.entries = []; }
  if (S.entries.length && !(saved && 'diary' in saved)) S.settings.diary = true;
  await saveSettings();
  applySettings();
  if (r.migrated) { const p = document.createElement('p'); p.className = 'banner'; p.textContent = t('migrated', { n: r.migrated }); $('start').prepend(p); }
  const mg = S.migration;
  if (mg && !mg.error && (mg.changed + mg.restamped) > 0) { const p = document.createElement('p'); p.className = 'banner'; p.id = 'migrBanner'; p.textContent = t('migr_banner', { v: currentAlgo().rules, n: mg.changed + mg.restamped, c: mg.changed }); $('start').prepend(p); }
  trackLayout();
  if (!PUBLIC_DEMO) { showReloadNotice(); initPWA(); }
}
// 2.1.1: drugi tab je obrisao sve podatke (ili otvorio bazu novom verzijom). Ovaj tab ne smije dalje prikazivati
// ni vraćati obrisane podatke: zatvara provjeru i dijalog i ponovo se učitava (veza sa bazom je već zatvorena).
let externalResetDone = false;
function resetAfterExternalChange(kind) {
  if (externalResetDone) return; externalResetDone = true;
  try { stopSpeech(); if ($('dlg').open) $('dlg').close(); } catch (e) { /* */ }
  try { S.entries = []; S.check = null; } catch (e) { /* */ }
  try { sessionStorage.setItem('provjera.reloadNotice', kind); } catch (e) { /* */ }
  setTimeout(() => location.reload(), 300);
}
function showReloadNotice() {
  let k = null; try { k = sessionStorage.getItem('provjera.reloadNotice'); sessionStorage.removeItem('provjera.reloadNotice'); } catch (e) { k = null; }
  if (!k) return;
  const p = document.createElement('p'); p.className = 'banner'; p.id = 'otherTabMsg'; p.setAttribute('role', 'status'); p.textContent = t('other_tab_reset');
  $('p-nova').prepend(p);
}
// 2.1.1: javna demonstracija: sakrivaju se fotografije, unos bez fotografije, dnevnik, izvještaji, uvoz i brisanje.
function setupPublicDemo() {
  document.body.dataset.variant = 'public-demo';
  for (const id of ['tab-ist', 'tab-stat', 'tab-izv', 'tab-dev', 'tab-info', 'p-ist', 'p-stat', 'p-izv', 'p-dev', 'p-info']) $(id).hidden = true;
  document.querySelector('.sos').hidden = true;
  document.documentElement.style.setProperty('--sosH', '0px');
  $('countryAsk').hidden = true;
  for (const id of ['sAge', 'sCountry']) $(id).closest('label').hidden = true;
  document.querySelector('[data-i18n="tag_not_device"]').setAttribute('data-i18n', 'pubdemo_tag');
  document.querySelector('[data-i18n="start_limits_title"]').closest('.card').hidden = true;
  for (const id of ['startBtns', 'fReplaceLbl', 'sDiaryLbl', 'sDevLbl', 'privCard', 'pwaCard']) $(id).hidden = true;
  document.querySelector('#start .hero > .lead:not(#pubDemoLead)').hidden = true;
  $('pubDemoLead').hidden = false; $('demoTitle').setAttribute('data-i18n', 'pubdemo_title');
  $('pubDemoBanner').hidden = false;
}
boot().catch(e => { const p = document.createElement('p'); p.className = 'err'; p.textContent = t('boot_err', { e: e && e.message }); document.body.prepend(p); });
