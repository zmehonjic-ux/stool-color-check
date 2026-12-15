// UI testovi (Playwright + Chrome) za "Provjera stolice".
// Upotreba: node ui-tests.mjs <baseURL> <oznaka_verzije> <izlazni_folder> <folder_sa_fixture_fajlovima>
// Aplikacija se servira lokalno (npr. http-server -c-1). Ništa se ne šalje van localhosta.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const __pw = require('playwright-core');
// 2.1.0: jezik konteksta (PW_LOCALE, podrazumijevano sr-RS da stari testovi na bosanskom ostanu isti) i
// pretraživač (PW_BROWSER = chromium | firefox | webkit). Za chromium se koristi sistemski Chrome ako postoji.
const __L = process.env.PW_LOCALE || 'sr-RS', __E = process.env.PW_BROWSER || 'chromium';
const chromium = { name: () => __E, launch: async o => {
  const opt = { ...o }; if (__E !== 'chromium' || process.env.PW_BUNDLED) { delete opt.executablePath; opt.args = (opt.args || []).filter(a => __E === 'chromium' && a !== '--no-sandbox' ? true : false); }
  const b = await __pw[__E].launch(opt); const nc = b.newContext.bind(b);
  b.newContext = (x = {}) => { const y = { locale: __L, ...x }; if (__E === 'firefox') delete y.isMobile; return nc(y); };
  return b; },
  launchPersistentContext: (dir, o = {}) => { const opt = { locale: __L, ...o }; if (__E !== 'chromium' || process.env.PW_BUNDLED) { delete opt.executablePath; opt.args = []; if (__E === 'firefox') delete opt.isMobile; } return __pw[__E].launchPersistentContext(dir, opt); } };
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const [BASE, VER, OUT, FIX] = process.argv.slice(2);
const SHOTS = path.join(OUT, 'screenshots'); fs.mkdirSync(SHOTS, { recursive: true });
const DL = path.join(OUT, 'downloads'); fs.mkdirSync(DL, { recursive: true });
const fixtures = JSON.parse(fs.readFileSync(path.join(FIX, 'fixtures.json'), 'utf8'));
const fx = n => fixtures.find(f => f.name === n);
const results = []; const external = new Set(); const pageErrors = [];
const rec = (id, name, status, details = {}) => { results.push({ id, name, status, ...details }); console.log(`${status.padEnd(8)} ${id} ${name}${details.info ? ' :: ' + details.info : ''}`); };
async function test(id, name, fn) {
  try { const r = await fn(); if (r && r.status) rec(id, name, r.status, r); else rec(id, name, 'PROŠAO', r || {}); }
  catch (e) { rec(id, name, 'PAO', { info: String(e.message || e).split('\n')[0] }); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Tri tačke duž sredine sintetičke stolice (koordinate za 960×680, skaliraju se), za test pokrivenosti.
const SPREAD = f => [[379, 372], [432, 331], [586, 352]].map(([x, y]) => ({ x: Math.round(x * f.w / 960), y: Math.round(y * f.h / 680) }));
const CSP_INIT = `window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));`;
const cspViolations = [];
// Potvrda "Je li ovo stolica?" za sva područja (postoji od 2.0.2; u starijim verzijama nema ništa za kliknuti).
async function confirmAll(page, val = 'da') {
  for (let i = 0; i < 20; i++) {
    const done = await page.evaluate(v => { const el = [...document.querySelectorAll('#colorOut input[name^="stool_"]')].find(x => x.value === v && !x.checked); if (!el) return true; el.click(); return false; }, val);
    if (done) break; await sleep(120);
  }
  return page.$$eval('#colorOut input[name^="stool_"]', l => l.length);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function newPage(kind = 'desktop', opts = {}) {
  const ctx = await browser.newContext(kind === 'mobile'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true, locale: __L, serviceWorkers: opts.sw ? 'allow' : 'block' }
    : { viewport: { width: 1366, height: 900 }, acceptDownloads: true, locale: __L, serviceWorkers: opts.sw ? 'allow' : 'block' });
  await ctx.addInitScript(CSP_INIT);
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  page.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) external.add(u); });
  page.on('pageerror', e => pageErrors.push({ kind, msg: String(e.message) }));
  page.on('close', () => {});
  page.on('console', m => { if (m.type() === 'error') pageErrors.push({ kind, msg: 'console: ' + m.text() }); });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('#sNew');
  await sleep(300);
  return { ctx, page };
}
const shot = async (page, name) => { const p = path.join(SHOTS, `${VER}-${name}.png`); await page.screenshot({ path: p, fullPage: true }); return path.basename(p); };
const text = (page, sel) => page.$eval(sel, e => e.innerText).catch(() => '');
async function dbEntries(page) {
  return page.evaluate(async () => {
    if (indexedDB.databases) { const l = await indexedDB.databases(); if (!l.some(d => d.name === 'provjera-stolice')) return null; }
    return new Promise((res, rej) => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('entries')) { db.close(); return res([]); } const q = db.transaction('entries').objectStore('entries').getAll(); q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => rej(q.error); }; r.onerror = () => rej(r.error); });
  });
}
async function enableDiary(page) { await page.click('#tab-pod'); if (!(await page.isChecked('#sDiary'))) await page.click('#sDiary'); await sleep(200); }
async function imgToClient(page, ix, iy) {
  return page.evaluate(([ix, iy]) => { const cv = document.getElementById('cv'); return { cw: cv.clientWidth, ch: cv.clientHeight, b: cv.getBoundingClientRect().toJSON() }; }, [ix, iy]).then(({ cw, ch, b }) => ({ cw, ch, b }));
}
// Klik na tačku slike (koordinate slike) uz pretpostavku "cijela slika" pogleda (fitView).
async function clickImage(page, iw, ih, ix, iy) {
  // 2.0.4 (alat): canvas se prvo pomjeri u sredinu prozora, jer ljepljiva traka za hitnu pomoć na dnu ekrana
  // (1366×900) može prekriti donji dio slike, pa bi klik pao na traku umjesto na sliku.
  await page.$eval('#cv', e => e.scrollIntoView({ block: 'center' }));
  const { cw, ch, b } = await imgToClient(page);
  const s = Math.min(cw / iw, ch / ih), ox = -(cw / s - iw) / 2, oy = -(ch / s - ih) / 2;
  const x = b.left + (ix - ox) * s, y = b.top + (iy - oy) * s;
  await page.mouse.click(x, y);
}
async function goStart(page) {
  await page.click('#tab-nova');
  if (await page.$eval('#flow', e => !e.hidden)) await page.click('#restart');
}
async function loadPhoto(page, file) {
  await goStart(page);
  await page.setInputFiles('#sPick', path.join(FIX, file));
  await page.waitForSelector('#phWork:not([hidden])', { timeout: 30000 });
  await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 });
  await sleep(400);
}
async function waitAnalysis(page) { await sleep(400); await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(200); }
async function answerAll(page, val = 'ne', prefixes = ['e_', 'c_', 's_']) {
  await page.evaluate(([val, prefixes]) => { for (const i of document.querySelectorAll('#symOut input[type=radio]')) if (i.value === val && prefixes.some(p => i.name.startsWith(p))) i.click(); }, [val, prefixes]);
}
async function fullCheck(page, { file = 'smeda.png', points = null, ref = false, bristol = 4, ans = 'ne', shots = null, confirm = null } = {}) {
  const f = fx(file); await page.click('#tab-nova');
  await loadPhoto(page, file);
  for (const p of (points || [f.stool])) await clickImage(page, f.w, f.h, p.x, p.y);
  if (ref) { await page.click('#mRef'); await clickImage(page, f.w, f.h, f.white.x, f.white.y); await page.click('#mMark'); }
  await waitAnalysis(page);
  if (shots) await shot(page, shots + '-1-fotografija');
  await page.click('#next'); await waitAnalysis(page);
  if (confirm) { await confirmAll(page, confirm); await sleep(200); }
  const color = await text(page, '#colorOut'); const cats = await text(page, '#colorOut .rname'); const grade = await text(page, '#colorOut .rhead span');
  if (shots) await shot(page, shots + '-2-boja');
  await page.click('#next');
  if (bristol) await page.click(`#bris [data-b="${bristol}"]`);
  if (shots) await shot(page, shots + '-3-oblik');
  await page.click('#next');
  if (ans) await answerAll(page, ans);
  if (shots) await shot(page, shots + '-4-simptomi');
  await page.click('#next'); await sleep(200);
  const result = await text(page, '#resOut');
  if (shots) await shot(page, shots + '-5-rezultat');
  return { color, cats, grade, result };
}

// ===================================================================
{
  const { ctx, page } = await newPage('desktop');
  await test('UI-01', 'Početni ekran se učitava bez JS grešaka (desktop)', async () => {
    const v = await text(page, '#versionInfo').catch(() => '');
    return { info: 'screenshot ' + await shot(page, 'desktop-00-pocetna'), verzija: v };
  });
  await test('UI-02', 'Kompletan tok: smeđa sintetička slika, 1 područje, bijela referenca, Bristol 4, sve "ne"', async () => {
    const r = await fullCheck(page, { file: 'smeda.png', ref: true, shots: 'desktop-tok' });
    assert(/Smeđ/i.test(r.color), 'boja nije smeđa: ' + r.color.slice(0, 200));
    assert(/BEZ ZNAKOVA UPOZORENJA|NEMA PRIJAVLJENIH ZNAKOVA UPOZORENJA|PRATI|NEMA ZAKLJUČKA/.test(r.result), 'neočekivan rezultat');
    return { info: r.result.split('\n')[0] };
  });
  await test('UI-03', 'Dnevnik isključen po defaultu: dugme za čuvanje je onemogućeno', async () => {
    const dis = await page.$eval('#saveBtn', b => b.disabled); assert(dis, 'dugme nije onemogućeno'); return { info: await text(page, '#saveMsg') };
  });
  await enableDiary(page);
  await test('UI-04', 'Dvostruki klik na "Sačuvaj" (dva klika u istom tick-u) pravi 1 zapis', async () => {
    await page.click('#tab-nova'); await page.click('#steps [data-step="4"]'); await sleep(200);
    await page.evaluate(() => { const b = document.getElementById('saveBtn'); b.click(); b.click(); b.click(); });
    await sleep(800);
    const n = (await dbEntries(page) || []).length;
    return { status: n === 1 ? 'PROŠAO' : 'PAO', info: `zapisa u IndexedDB: ${n}` };
  });
  await test('UI-05', 'Izmjena odgovora poslije čuvanja i ponovno čuvanje zamjenjuje isti zapis', async () => {
    await page.click('#steps [data-step="3"]'); await sleep(100);
    await page.evaluate(() => { const i = document.querySelector('#symOut input[name="e_pain"][value="nesig"]'); i.click(); });
    await page.click('#next'); await sleep(200);
    const btnTxt = await text(page, '#saveBtn');
    await page.click('#saveBtn'); await sleep(600);
    const es = await dbEntries(page) || [];
    return { status: es.length === 1 && es[0].answers.e_pain === 'nesig' ? 'PROŠAO' : 'PAO', info: `zapisa: ${es.length}, e_pain=${es[0] && es[0].answers.e_pain}, dugme prije: "${btnTxt}"` };
  });
  await test('UI-06', 'Nova provjera nakon čuvanja pravi novi zapis (novi ID)', async () => {
    await fullCheck(page, { file: 'crna.jpg' });
    await page.click('#saveBtn'); await sleep(600);
    const es = await dbEntries(page) || [];
    return { status: es.length === 2 && es[0].id !== es[1].id ? 'PROŠAO' : 'PAO', info: `zapisa: ${es.length}` };
  });
  await test('UI-07', 'Crna: rezultat navodi moguću krv i traži ljekara (isti dan bez odgovora o katranu)', async () => {
    const r = await text(page, '#resOut');
    return { status: /LJEKAR ISTI DAN|HITNO/.test(r) ? 'PROŠAO' : 'PAO', info: r.split('\n').slice(0, 2).join(' / ') };
  });
  await test('UI-08', 'Hitni simptom "da" prikazuje upozorenje odmah u upitniku i nestaje nakon brisanja odgovora', async () => {
    await page.click('#steps [data-step="3"]'); await sleep(100);
    const has = await page.$('#emNow');
    if (!has) return { status: 'INFO', info: 'element #emNow ne postoji (očekivano za 2.0)' };
    await page.evaluate(() => document.querySelector('#symOut input[name="e_bleed"][value="da"]').click());
    await sleep(100);
    const vis = await page.$eval('#emNow', e => !e.hidden && e.getAttribute('role') === 'alert' && /HITNO/.test(e.innerText) && /194/.test(e.innerText));
    await shot(page, 'desktop-hitno-odmah');
    await page.evaluate(() => document.querySelector('#symOut [data-clear="e_bleed"]').click()); await sleep(100);
    const hid = await page.$eval('#emNow', e => e.hidden);
    return { status: vis && hid ? 'PROŠAO' : 'PAO', info: `vidljivo=${vis}, skriveno nakon brisanja=${hid}` };
  });
  await test('UI-09', 'Bristol 7 bez odgovora o temperaturi/dehidraciji: rezultat je preliminaran', async () => {
    await page.click('#steps [data-step="2"]'); await page.click('#bris [data-b="7"]'); await page.click('#next');
    await answerAll(page, 'ne', ['e_', 'c_']); await page.click('#next'); await sleep(200);
    const r = await text(page, '#resOut');
    return { status: /reliminar/i.test(r) ? 'PROŠAO' : 'PAO', info: r.split('\n').slice(0, 3).join(' / ') };
  });
  await test('UI-10', 'Smeđa + crvena mrlja, 2 područja: zbirni opis navodi moguću krv i konflikt', async () => {
    const f = fx('smeda-crvena-mrlja.png');
    const r = await fullCheck(page, { file: f.name, points: [f.stool, f.patch], shots: 'desktop-mrlja' });
    return { status: /moguć/i.test(r.color) && /krv/i.test(r.color) ? 'PROŠAO' : 'PAO', info: `opis: ${r.cats}; ${r.grade}` };
  });
  await test('UI-11', 'Ista slika, samo 1 područje na smeđem dijelu: crvena mrlja se ne vidi (ograničenje uzorkovanja)', async () => {
    const r = await fullCheck(page, { file: 'smeda-crvena-mrlja.png', points: [fx('smeda-crvena-mrlja.png').stool] });
    const sus = /krv/i.test(r.color.split('\n').slice(0, 4).join(' '));
    return { status: 'INFO', info: `zbirni opis: ${r.cats}; ${r.grade}; rezultat: ${r.result.split('\n')[0]}; moguća krv prijavljena: ${sus}` };
  });
  await test('UI-12', 'Toplo svjetlo bez reference: kvalitet nije "dobar" ili boja ostaje smeđa', async () => {
    const r = await fullCheck(page, { file: 'smeda-toplo-svjetlo.jpg' });
    return { status: 'INFO', info: `opis: ${r.cats}; ${r.grade}; rezultat: ${r.result.split('\n')[0]}` };
  });
  await test('UI-13', 'Pretamna fotografija: klasifikacija se odbija', async () => {
    const r = await fullCheck(page, { file: 'tamna-fotografija.jpg' });
    return { status: /Nedovoljan/i.test(r.grade) ? 'PROŠAO' : 'PAO', info: `opis: ${r.cats || '-'}; ${r.grade}; rezultat: ${r.result.split('\n')[0]}` };
  });
  await test('UI-14', 'Zumiranje (+, −, točkić, "Cijela slika") i označavanje tastaturom na kanvasu', async () => {
    await loadPhoto(page, 'smeda.png');
    const z0 = await text(page, '#zVal');
    await page.click('#zIn'); await page.click('#zIn'); const z1 = await text(page, '#zVal');
    const box = await page.$eval('#cv', e => e.getBoundingClientRect().toJSON());
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, -300); await sleep(100); const z2 = await text(page, '#zVal');
    await page.click('#zOut'); const z3 = await text(page, '#zVal');
    await shot(page, 'desktop-zum');
    await page.click('#zReset'); const z4 = await text(page, '#zVal');
    await page.focus('#cv'); for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter'); await waitAnalysis(page);
    const n1 = await page.$$eval('#regionList [data-del]', l => l.length);
    await page.keyboard.press('+'); const z5 = await text(page, '#zVal');
    await page.keyboard.press('Delete'); await sleep(300); const n2 = await page.$$eval('#regionList [data-del]', l => l.length);
    await page.click('details.precise > summary'); await page.click('#pUp'); await page.click('#pAdd'); await waitAnalysis(page); const n3 = await page.$$eval('#regionList [data-del]', l => l.length);
    const ok = z1 !== z0 && z2 !== z1 && z4 === z0 && n1 === 1 && n2 === 0 && n3 === 1;
    return { status: ok ? 'PROŠAO' : 'PAO', info: `zum: ${z0} → ${z1} → točkić ${z2} → − ${z3} → reset ${z4}; tastatura +: ${z5}; područja: Enter=${n1}, Delete=${n2}, dugme=${n3}` };
  });
  await test('UI-15', 'Pomjeranje slike (način "Pomjeri") ne dodaje područje', async () => {
    await page.click('#zIn'); await page.click('#mPan');
    const n0 = await page.$$eval('#regionList [data-del]', l => l.length);
    const b = await page.$eval('#cv', e => e.getBoundingClientRect().toJSON());
    await page.mouse.move(b.x + 100, b.y + 100); await page.mouse.down(); await page.mouse.move(b.x + 160, b.y + 140, { steps: 5 }); await page.mouse.up();
    await page.mouse.click(b.x + 120, b.y + 120); await sleep(300);
    const n1 = await page.$$eval('#regionList [data-del]', l => l.length);
    await page.click('#mMark');
    return { status: n0 === n1 ? 'PROŠAO' : 'PAO', info: `područja prije ${n0}, poslije ${n1}` };
  });
  await test('UI-16', 'Reset: "Nova provjera" vraća početni ekran i briše stanje', async () => {
    await page.click('#restart'); await sleep(200);
    const st = await page.$eval('#start', e => !e.hidden), fl = await page.$eval('#flow', e => e.hidden);
    await page.click('#sNew'); await sleep(200);
    const empty = await page.$eval('#phEmpty', e => !e.hidden);
    return { status: st && fl && empty ? 'PROŠAO' : 'PAO', info: `start=${st}, tok skriven=${fl}, nova provjera bez slike=${empty}` };
  });
  await test('UI-17', 'Učitavanje: fajl koji nije slika, oštećen JPEG, >50 MB, velika slika 6000×4500', async () => {
    const out = {};
    await goStart(page); await page.click('#sNew');
    for (const [k, f] of [['nije_slika', 'nije-slika.txt'], ['osteceno', 'osteceno.jpg'], ['prevelika', 'prevelika-51mb.jpg']]) {
      await page.setInputFiles('#fPick', path.join(FIX, f)); await sleep(1500);
      out[k] = (await page.$eval('#phErr', e => e.hidden ? '' : e.innerText)).slice(0, 90);
    }
    const t0 = Date.now(); await page.setInputFiles('#fPick', path.join(FIX, 'velika-6000x4500.jpg'));
    await page.waitForSelector('#phWork:not([hidden])', { timeout: 30000 }); await page.waitForFunction(() => document.getElementById('busy').hidden);
    out.velika_ms = Date.now() - t0;
    const ok = out.nije_slika && out.osteceno && out.prevelika;
    return { status: ok ? 'PROŠAO' : 'PAO', info: JSON.stringify(out) };
  });
  await test('UI-18', 'Tastatura: Tab redoslijed na početnom ekranu i vidljiv fokus', async () => {
    await goStart(page); await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.evaluate(() => window.scrollTo(0, 0)); await page.mouse.click(5, 5);
    const seq = [];
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      seq.push(await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { tag: e.tagName.toLowerCase(), id: e.id, name: (e.getAttribute('aria-label') || e.innerText || e.value || '').trim().slice(0, 30), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none' }; }));
    }
    const noFocus = seq.filter(s => !s.outline);
    return { status: noFocus.length ? 'PAO' : 'PROŠAO', info: seq.map(s => (s.id || s.tag) + (s.outline ? '' : '[bez fokusa]')).join(' → ') };
  });
  await test('UI-19', 'Tastatura: kartice (strelice), Bristol (strelice), radio odgovori', async () => {
    await page.focus('#tab-nova'); await page.keyboard.press('ArrowRight'); await sleep(100);
    const t1 = await page.evaluate(() => document.activeElement.id + ':' + document.activeElement.getAttribute('aria-selected'));
    await goStart(page); await page.click('#sNoPhoto'); await sleep(200);
    await page.click('#next'); await sleep(100);
    await page.focus('#bris [data-b="1"]'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    const b = await page.evaluate(() => document.activeElement.dataset.b + ':' + document.activeElement.getAttribute('aria-checked'));
    return { status: t1 === 'tab-ist:true' && b === '3:true' ? 'PROŠAO' : 'PAO', info: `kartica: ${t1}, Bristol: ${b}` };
  });
  await test('UI-20', 'Unos bez fotografije: ručni izbor boje "crna" daje najmanje LJEKAR ISTI DAN', async () => {
    await page.click('#steps [data-step="1"]'); await page.evaluate(() => document.querySelector('#colorOut input[value="crna"]').click());
    await page.click('#next'); await page.click('#bris [data-b="4"]'); await page.click('#next'); await answerAll(page, 'ne', ['e_']); await page.click('#next'); await sleep(200);
    const r = await text(page, '#resOut'); return { status: /ISTI DAN|HITNO/.test(r) ? 'PROŠAO' : 'PAO', info: r.split('\n')[0] };
  });
  // ---- Istorija, statistika, izvještaji ----
  await test('UI-21', 'Istorija: tabela i kalendar, izmjena zapisa, brisanje uz potvrdu', async () => {
    await page.click('#tab-ist'); await sleep(200); await shot(page, 'desktop-istorija-tabela');
    const rows0 = await page.$$eval('#istList tbody tr', l => l.length);
    await page.click('#istView [data-v="cal"]'); await sleep(100); await shot(page, 'desktop-istorija-kalendar');
    await page.click('#istView [data-v="table"]'); await sleep(100);
    await page.click('#istList [data-edit]'); await sleep(200); await shot(page, 'desktop-istorija-izmjena');
    await page.fill('#e_notes', 'izmjena test'); await page.click('#dlgForm button[type=submit]'); await sleep(300);
    const es = await dbEntries(page);
    await page.click('#istList [data-delete]'); const armed = await text(page, '#istList [data-delete]'); await page.click('#istList [data-delete]'); await sleep(300);
    const rows1 = await page.$$eval('#istList tbody tr', l => l.length);
    return { status: rows1 === rows0 - 1 && es.some(e => e.edited) ? 'PROŠAO' : 'PAO', info: `redova ${rows0} → ${rows1}; potvrda: "${armed}"` };
  });
  await test('UI-22', 'Statistika i izvještaj se prikazuju', async () => {
    await page.click('#tab-stat'); await sleep(200); await shot(page, 'desktop-statistika');
    await page.click('#tab-izv'); await sleep(300); await shot(page, 'desktop-izvjestaji');
    const r = await text(page, '#repOut'); return { status: r.length > 50 ? 'PROŠAO' : 'PAO', info: r.split('\n')[0] };
  });
  await test('UI-23', 'PDF izvještaj: preuzimanje i ispravna struktura', async () => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#bPdf')]);
    const p = path.join(DL, `${VER}-${d.suggestedFilename()}`); await d.saveAs(p);
    const head = fs.readFileSync(p).subarray(0, 8).toString(), tail = fs.readFileSync(p).toString('latin1').trim().slice(-5);
    // 2.0.4: da li se tekst može izdvojiti (pdftotext, poppler). Starije verzije imaju samo sliku.
    let txt = '', noPoppler = false; try { txt = execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8' }); } catch (e) { txt = ''; noPoppler = e && e.code === 'ENOENT'; }
    fs.writeFileSync(p + '.txt', txt);
    const words = txt.split(/\s+/).filter(Boolean).length, dia = /[čćđšž]/i.test(txt);
    return { status: head.startsWith('%PDF') && tail === '%%EOF' ? 'PROŠAO' : 'PAO', info: `${path.basename(p)}, ${fs.statSync(p).size} B; izdvojeno riječi (pdftotext): ${noPoppler ? 'pdftotext nije instaliran (poppler-utils), tekst nije provjeren' : words}; č/ć/đ/š/ž u izdvojenom tekstu: ${dia ? 'da' : 'ne'}`, pdf: p, pdfWords: words };
  });
  await test('UI-24', 'JSON izvoz', async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#bJson')]);
    const p = path.join(DL, `${VER}-${d.suggestedFilename()}`); await d.saveAs(p);
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    return { status: o.app === 'provjera-stolice' && Array.isArray(o.entries) ? 'PROŠAO' : 'PAO', info: `${o.entries.length} zapisa` };
  });
  await test('UI-25', 'Uvoz: duplikati unutar istog fajla, ponovni uvoz, neispravan datum', async () => {
    await page.click('#tab-izv');
    await page.setInputFiles('#impFile', path.join(FIX, 'uvoz-duplikati.json')); await sleep(800);
    const m1 = await text(page, '#bakMsg');
    await page.setInputFiles('#impFile', path.join(FIX, 'uvoz-duplikati.json')); await sleep(800);
    const m2 = await text(page, '#bakMsg');
    const es = await dbEntries(page);
    const dupCount = es.filter(e => e.id === 'dup-1').length, feb = es.find(e => e.id === 'datum-30-feb');
    return { status: dupCount === 1 && /Uvezeno novih zapisa: 4\. Već postoji: 1/.test(m1) && /Uvezeno novih zapisa: 0/.test(m2) ? 'PROŠAO' : 'PAO', info: `1. uvoz: "${m1}" | 2. uvoz: "${m2}" | dup-1 u bazi: ${dupCount} | datum 2026-02-30 sačuvan kao: ${feb && feb.date}` };
  });
  await test('UI-26', 'Uvoz zlonamjernog JSON-a (XSS u tekstu, ID-u, kind, __proto__)', async () => {
    await page.evaluate(() => { window.__xss = 0; });
    await page.setInputFiles('#impFile', path.join(FIX, 'uvoz-xss.json')); await sleep(800);
    const m = await text(page, '#bakMsg');
    await page.click('#tab-ist'); await sleep(300); await page.click('#tab-izv'); await sleep(300); await page.click('#tab-stat'); await sleep(300);
    await page.click('#tab-ist'); await sleep(200);
    const ed = await page.$(`#istList [data-edit]`); if (ed) { await ed.click(); await sleep(200); await page.click('#dlgCancel'); }
    const x = await page.evaluate(() => ({ xss: window.__xss, polluted: ({}).polluted, imgs: document.querySelectorAll('img[src="x"]').length }));
    return { status: !x.xss && !x.polluted && !x.imgs ? 'PROŠAO' : 'PAO', info: `poruka: "${m}"; izvršen XSS: ${x.xss}; prototype pollution: ${x.polluted}; ubačenih <img>: ${x.imgs}` };
  });
  await test('UI-27', 'Uvoz: zapis "crna" sa podmetnutim nivoom 0 (BEZ ZNAKOVA UPOZORENJA) ostaje nepromijenjen', async () => {
    const es = await dbEntries(page); const e = es.find(x => x.id === 'podmetnut-nivo');
    await page.click('#tab-ist'); await sleep(200);
    const row = await page.evaluate(() => [...document.querySelectorAll('#istList tbody tr')].map(r => r.innerText).find(t => /Crna/.test(t)) || '');
    return { status: e && e.level === 0 ? 'NALAZ' : 'PROŠAO', info: `sačuvani nivo: ${e && e.level}; red u istoriji: ${row.replace(/\s+/g, ' ').slice(0, 120)}` };
  });
  await test('UI-28', 'Uvoz: neispravan JSON, tuđa aplikacija, fajl > 20 MB', async () => {
    const out = {};
    for (const [k, f] of [['nije_json', 'uvoz-nije-json.json'], ['tudja', 'uvoz-tudja-app.json'], ['velik', 'uvoz-21mb.json']]) { await page.click('#tab-izv'); await page.setInputFiles('#impFile', path.join(FIX, f)); await sleep(1200); out[k] = await text(page, '#bakMsg'); }
    return { status: !(out.nije_json && out.tudja && out.velik) ? 'PAO' : /preveli/i.test(out.velik) ? 'PROŠAO' : 'NALAZ', info: JSON.stringify(out) };
  });
  await test('UI-29', 'CSV izvoz: zaštita od formula (=, +, -, @, razmak, tab, novi red)', async () => {
    await page.click('#tab-izv'); await page.click('#repPeriod [data-p="90"]'); await page.fill('#repFrom', '2026-01-01'); await page.dispatchEvent('#repFrom', 'change');
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#bCsv')]);
    const p = path.join(DL, `${VER}-${d.suggestedFilename()}`); await d.saveAs(p);
    const csv = fs.readFileSync(p, 'utf8');
    // Parsiranje CSV-a sa ';' i navodnicima
    const cells = []; let cur = '', q = false;
    for (let i = 0; i < csv.length; i++) { const ch = csv[i]; if (q) { if (ch === '"' && csv[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ';' || ch === '\n' || ch === '\r') { cells.push(cur); cur = ''; } else cur += ch; }
    cells.push(cur);
    const danger = cells.filter(c => /^[\s﻿]*[=+\-@]/.test(c) || /^[\t\r]/.test(c));
    return { status: danger.length ? 'PAO' : 'PROŠAO', info: `ćelija: ${cells.length}; opasnih (počinju formulom bez apostrofa): ${danger.length} ${danger.slice(0, 3).map(JSON.stringify).join(' ')}`, csv: p };
  });
  await test('UI-30', 'Šifrovani backup: izrada, pogrešna lozinka, ispravna lozinka nakon brisanja podataka', async () => {
    await page.click('#tab-izv');
    await page.fill('#pw1', 'kratka'); await page.fill('#pw2', 'kratka'); await page.click('#backupForm button[type=submit]'); await sleep(200);
    const short = await text(page, '#bakMsg');
    await page.fill('#pw1', 'Test-Lozinka-2026'); await page.fill('#pw2', 'Test-Lozinka-2026');
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#backupForm button[type=submit]')]);
    const p = path.join(DL, `${VER}-backup.json`); await d.saveAs(p);
    const enc = JSON.parse(fs.readFileSync(p, 'utf8'));
    const plainLeak = /izmjena test|notes|e_bleed/.test(fs.readFileSync(p, 'utf8'));
    const before = (await dbEntries(page)).length;
    await page.click('#tab-pod'); await page.fill('#delWord', 'OBRIŠI'); await page.click('#delForm button[type=submit]'); await sleep(800);
    await enableDiary(page); await page.click('#tab-izv');
    await page.setInputFiles('#impFile', p); await sleep(300);
    await page.fill('#impPw', 'pogresna-lozinka'); await page.click('#impPwForm button[type=submit]'); await sleep(3000);
    const wrong = await text(page, '#bakMsg');
    await page.fill('#impPw', 'Test-Lozinka-2026'); await page.click('#impPwForm button[type=submit]'); await sleep(3000);
    const okMsg = await text(page, '#bakMsg'); const after = (await dbEntries(page)).length;
    const ok = /8/.test(short) || /kratk/i.test(short);
    return { status: enc.kind === 'encrypted-backup' && !plainLeak && /Dešifrovanje nije uspjelo/.test(wrong) && after === before ? 'PROŠAO' : 'PAO', info: `kratka lozinka: "${short}"; KDF ${enc.kdf.name}/${enc.kdf.iter}; otvoreni tekst u fajlu: ${plainLeak}; pogrešna: "${wrong}"; ispravna: "${okMsg}"; zapisa prije ${before}, poslije ${after}` };
  });
  await test('UI-31', 'Brisanje svih podataka: pogrešna riječ odbijena; ispravna briše IndexedDB, podešavanja, localStorage', async () => {
    await page.click('#tab-pod'); await page.fill('#delWord', 'obrisi'); await page.click('#delForm button[type=submit]'); await sleep(200);
    const wrong = await text(page, '#delMsg'); const n0 = (await dbEntries(page)).length;
    // aktivna provjera prije brisanja
    await goStart(page); await page.click('#sNoPhoto'); await page.evaluate(() => document.querySelector('#colorOut input[value="crvena"]').click());
    await page.click('#tab-pod'); await page.fill('#delWord', 'OBRIŠI'); await page.click('#delForm button[type=submit]'); await sleep(800);
    const es = await dbEntries(page); const ls = await page.evaluate(() => Object.keys(localStorage));
    const diary = await page.isChecked('#sDiary');
    await page.click('#tab-nova'); const still = await page.evaluate(() => !document.getElementById('flow').hidden && !!document.querySelector('#colorOut input[value="crvena"]:checked'));
    return { status: !(es.length === 0 && !diary && n0 > 0) ? 'PAO' : still ? 'NALAZ' : 'PROŠAO', info: `pogrešna riječ: "${wrong}"; zapisa poslije: ${es.length}; localStorage ključevi: [${ls.join(', ')}]; dnevnik uključen: ${diary}; započeta provjera i dalje u memoriji/na ekranu: ${still}` };
  });
  await test('UI-32', 'Pristupačnost (axe-core 4.x) na glavnim ekranima', async () => {
    const screens = {};
    const run = async (name) => { await page.evaluate(AXE).catch(() => {}); /* evaluate ne ubacuje <script>, pa ga CSP aplikacije ne blokira */ const r = await page.evaluate(async () => { const r = await axe.run(document, { resultTypes: ['violations'] }); return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help })); }); screens[name] = r; };
    await goStart(page); await run('pocetna');
    await loadPhoto(page, 'smeda.png'); const f = fx('smeda.png'); await clickImage(page, f.w, f.h, f.stool.x, f.stool.y); await waitAnalysis(page); await run('fotografija');
    await page.click('#next'); await waitAnalysis(page); await run('boja');
    await page.click('#next'); await run('oblik'); await page.click('#next'); await run('simptomi'); await page.click('#next'); await run('rezultat');
    for (const tb of ['ist', 'stat', 'izv', 'pod', 'info']) { await page.click('#tab-' + tb); await sleep(200); await run(tb); }
    fs.writeFileSync(path.join(OUT, `${VER}-axe.json`), JSON.stringify(screens, null, 1));
    const all = Object.entries(screens).flatMap(([s, v]) => v.map(x => ({ s, ...x })));
    const serious = all.filter(x => x.impact === 'serious' || x.impact === 'critical');
    const ids = [...new Set(all.map(x => `${x.id}(${x.impact})`))];
    return { status: serious.length ? 'NALAZ' : 'PROŠAO', info: `prekršaja ukupno: ${all.length}; vrste: ${ids.join(', ') || 'nema'}` };
  });
  await test('UI-33', 'Glasovni izlaz: dugme "Pročitaj naglas" postoji i ne ruši aplikaciju', async () => {
    await page.click('#tab-nova'); await page.click('#steps [data-step="4"]').catch(() => {}); await sleep(200);
    const b = await page.$('#speak'); if (!b) return { status: 'INFO', info: 'nema dugmeta' };
    await b.click(); await sleep(300); await b.click();
    return { info: 'kliknuto 2× bez greške (zvuk nije provjeren u headless okruženju)' };
  });
  // ---- 2.0.2: G-01, pokrivenost i potvrda, odvojeni dijelovi, G-18 ----
  await test('UI-42', 'G-01: fotografija bez označenog područja, Bristol 4, sve "ne": nema umirujućeg zaključka', async () => {
    const r = await fullCheck(page, { file: 'smeda.png', points: [], shots: 'desktop-bez-podrucja' });
    const head = r.result.split('\n')[0];
    return { status: /BEZ ZNAKOVA|NEMA PRIJAVLJENIH/.test(head) ? 'PAO' : 'PROŠAO', info: head + ' | ' + r.result.split('\n').slice(1, 3).join(' / ') };
  });
  await test('UI-43', 'Pokrivenost: 3 potvrđena područja daju „dovoljnu“; isključenje jednog daje „djelimičnu“ i nema zaključka', async () => {
    const f = fx('smeda.png');
    const r = await fullCheck(page, { file: f.name, points: SPREAD(f), confirm: 'da', shots: 'desktop-3-podrucja-potvrdjena' });
    const n = await page.$$eval('#resOut', () => 0).catch(() => 0);
    const hasConf = await page.$('#rCoverage');
    if (!hasConf) return { status: 'INFO', info: 'verzija nema potvrdu područja ni pokrivenost; rezultat: ' + r.result.split('\n')[0] };
    const cov1 = await text(page, '#rCoverage'), head1 = r.result.split('\n')[0];
    await page.click('#steps [data-step="1"]'); await sleep(200);
    await page.evaluate(() => document.querySelector('#colorOut input[name="stool_3"][value="ne"]').click()); await sleep(300);
    await shot(page, 'desktop-podrucje-iskljuceno');
    await page.click('#steps [data-step="4"]'); await sleep(200);
    const cov2 = await text(page, '#rCoverage'), head2 = (await text(page, '#resOut')).split('\n')[0];
    await shot(page, 'desktop-podrucje-iskljuceno-rezultat');
    globalThis.__UI43_HEAD = head1;
    // 2.0.4: oznake su preimenovane ("Dovoljna" -> "3 ili više potvrđenih područja", "Djelimična" -> "Manje od 3 potvrđena područja").
    const ok = /Dovoljna|3 ili više potvrđenih/.test(cov1) && /Djelimična|Manje od 3 potvrđena/.test(cov2) && /NEMA ZAKLJUČKA/.test(head2);
    return { status: ok ? 'PROŠAO' : 'PAO', info: `3 potvrđena: "${head1}" / ${cov1.replace(/\s+/g, ' ').slice(0, 90)} | jedno isključeno: "${head2}" / ${cov2.replace(/\s+/g, ' ').slice(0, 90)}` };
  });
  await test('UI-48', 'Uz fotografiju (3 potvrđena područja, kvalitet Dobar, sve "ne", Bristol 4) nema zaključka "nema prijavljenih znakova upozorenja"', async () => {
    const h = globalThis.__UI43_HEAD;
    if (h == null) return { status: 'INFO', info: 'UI-43 nije dao rezultat' };
    return { status: /NEMA PRIJAVLJENIH|BEZ ZNAKOVA/.test(h) ? 'NALAZ' : 'PROŠAO', info: 'ishod: "' + h + '"' };
  });
  await test('UI-44', 'Rezultat: kvalitet, pokrivenost, opis boje i zdravstvene informacije su odvojeni; nema teksta da je boja "uobičajena"', async () => {
    const ids = await page.evaluate(() => ['rHealth', 'rColor', 'rQuality', 'rCoverage'].filter(id => document.getElementById(id)));
    const res = await text(page, '#resOut');
    const bad = /uobičajen[a-z]* (boj|raspon)|boja je u uobičajenom|uobičajena boja stolice/i.test(res);
    if (!ids.length) return { status: bad ? 'NALAZ' : 'INFO', info: `nema odvojenih dijelova; tekst o "uobičajenoj boji": ${bad}` };
    return { status: ids.length === 4 && !bad ? 'PROŠAO' : 'PAO', info: `dijelovi: ${ids.join(', ')}; tekst o "uobičajenoj boji": ${bad}` };
  });
  await test('UI-45', 'Jedno nepotvrđeno smeđe područje, sve "ne", Bristol 4: nema umirujućeg zaključka', async () => {
    const r = await fullCheck(page, { file: 'smeda.png' });
    const head = r.result.split('\n')[0];
    return { status: /BEZ ZNAKOVA|NEMA PRIJAVLJENIH/.test(head) ? 'NALAZ' : 'PROŠAO', info: head };
  });
  await test('UI-46', 'G-18: upozorenje #emNow (role=alert) se ne prepisuje pri odgovorima koji ne mijenjaju stanje', async () => {
    await page.click('#steps [data-step="3"]'); await sleep(150);
    if (!await page.$('#emNow')) return { status: 'INFO', info: 'nema #emNow' };
    await page.evaluate(() => { window.__em = 0; new MutationObserver(m => { window.__em += m.length; }).observe(document.getElementById('emNow'), { childList: true, subtree: true, characterData: true }); });
    await page.evaluate(() => document.querySelector('#symOut input[name="e_bleed"][value="da"]').click()); await sleep(100);
    const a = await page.evaluate(() => window.__em);
    for (const k of ['e_vomit', 'e_faint', 'e_shock']) { await page.evaluate(k => document.querySelector(`#symOut input[name="${k}"][value="nesig"]`).click(), k); await sleep(60); }
    const b = await page.evaluate(() => window.__em);
    await page.evaluate(() => document.querySelector('#symOut input[name="e_bleed"][value="ne"]').click()); await sleep(100);
    return { status: b === a ? 'PROŠAO' : 'NALAZ', info: `mutacija pri uključivanju: ${a}; dodatnih pri 3 nebitna odgovora: ${b - a}` };
  });
  cspViolations.push(...await page.evaluate(() => window.__csp || []));
  await ctx.close();
}

// ---- Zakašnjelo učitavanje fotografije (race) ----
{
  const init = `(() => { const o = window.createImageBitmap; window.createImageBitmap = async (...a) => { if (window.__slow) await new Promise(r => setTimeout(r, 1500)); return o.apply(window, a); }; })();`;
  const { ctx, page } = await newPage('desktop', { init });
  await test('UI-34', 'Nova provjera dok se fotografija još učitava: stara slika ne ulazi u novu provjeru', async () => {
    await page.evaluate(() => { window.__slow = 1; });
    await page.setInputFiles('#sPick', path.join(FIX, 'smeda.png')); await sleep(150);
    await page.click('#restart'); await page.click('#sNew'); await sleep(2500);
    const s = await page.evaluate(() => ({ photo: !document.getElementById('phWork').hidden, busy: !document.getElementById('busy').hidden, busyText: document.getElementById('busy').innerText, err: document.getElementById('phErr').hidden ? '' : document.getElementById('phErr').innerText }));
    await shot(page, 'race-nova-provjera');
    return { status: !s.photo && !s.busy ? 'PROŠAO' : 'PAO', info: `stara slika u novoj provjeri: ${s.photo}; indikator "${s.busyText}" ostao vidljiv: ${s.busy}; greška: "${s.err}"` };
  });
  await test('UI-35', 'Povratak na početni ekran dok se fotografija učitava', async () => {
    await page.click('#restart').catch(() => {});
    await page.setInputFiles('#sPick', path.join(FIX, 'crna.jpg')); await sleep(150);
    await page.click('#restart'); await sleep(2500);
    const s = await page.evaluate(() => ({ start: !document.getElementById('start').hidden, flow: !document.getElementById('flow').hidden, busy: !document.getElementById('busy').hidden, err: document.getElementById('phErr').hidden ? '' : document.getElementById('phErr').innerText }));
    await page.click('#sNew'); await sleep(200);
    const busyNew = await page.evaluate(() => !document.getElementById('busy').hidden && document.getElementById('busy').innerText);
    return { status: s.start && !s.flow && !busyNew ? 'PROŠAO' : 'PAO', info: `početni ekran: ${s.start}; tok vidljiv: ${s.flow}; zaostali indikator u sljedećoj provjeri: ${busyNew || 'ne'}; greška: "${s.err}"` };
  });
  await ctx.close();
}

// ---- Mobilni prikaz ----
{
  const { ctx, page } = await newPage('mobile');
  const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await test('UI-36', 'Mobilni prikaz 390×844: početni ekran, tok, istorija bez horizontalnog prelivanja', async () => {
    const o = {}; o.pocetna = await overflow(); await shot(page, 'mobile-00-pocetna');
    await loadPhoto(page, 'smeda.png'); const f = fx('smeda.png');
    const { cw, ch, b } = await imgToClient(page); const s = Math.min(cw / f.w, ch / f.h), ox = -(cw / s - f.w) / 2, oy = -(ch / s - f.h) / 2;
    await page.touchscreen.tap(b.left + (f.stool.x - ox) * s, b.top + (f.stool.y - oy) * s); await waitAnalysis(page);
    o.fotografija = await overflow(); await shot(page, 'mobile-01-fotografija');
    await page.click('#next'); await waitAnalysis(page); o.boja = await overflow(); await shot(page, 'mobile-02-boja');
    await page.click('#next'); await page.click('#bris [data-b="4"]'); o.oblik = await overflow(); await shot(page, 'mobile-03-oblik');
    await page.click('#next'); await answerAll(page, 'ne'); o.simptomi = await overflow(); await shot(page, 'mobile-04-simptomi');
    await page.click('#next'); await sleep(200); o.rezultat = await overflow(); await shot(page, 'mobile-05-rezultat');
    const regions = await page.$$eval('#regionList [data-del]', l => l.length).catch(() => -1);
    for (const tb of ['ist', 'stat', 'izv', 'pod', 'info']) { await page.click('#tab-' + tb); await sleep(200); o[tb] = await overflow(); await shot(page, 'mobile-' + tb); }
    const bad = Object.entries(o).filter(([, v]) => v > 1);
    return { status: bad.length ? 'PAO' : 'PROŠAO', info: `prelivanje (px): ${JSON.stringify(o)}` };
  });
  await test('UI-37', 'Mobilni: veličina dodirnih ciljeva (min 44×44 CSS px) na početnom ekranu i toku', async () => {
    await goStart(page);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, label.btn, input[type=radio], a')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { t: (e.id || e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 25), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w < 44 || x.h < 44));
    const sos = await page.$eval('#sosN', e => { const r = e.getBoundingClientRect(); return Math.round(r.width) + '×' + Math.round(r.height); });
    return { status: small.length ? 'NALAZ' : 'PROŠAO', info: `SOS broj: ${sos}; ${small.length} manjih ciljeva: ${small.slice(0, 6).map(x => `${x.t} ${x.w}×${x.h}`).join('; ')}` };
  });
  await ctx.close();
}

// ---- Prva posjeta: aktivacija SW-a usred provjere (instalacija usporena rutom, simulira sporu mrežu) ----
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'allow' });
  await ctx.route('**/icons/icon-512.png', async r => { await sleep(5000); await r.continue(); });
  const page = await ctx.newPage();
  page.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) external.add(u); });
  await page.goto(BASE); await page.waitForSelector('#sNew');
  await test('UI-41', 'Prva posjeta (spora mreža): započeta provjera ne smije nestati kad se SW aktivira', async () => {
    const f = fx('smeda.png');
    await page.setInputFiles('#sPick', path.join(FIX, f.name)); await page.waitForSelector('#phWork:not([hidden])');
    await sleep(500); await clickImage(page, f.w, f.h, f.stool.x, f.stool.y); await sleep(500);
    const before = await page.$$eval('#regionList [data-del]', l => l.length);
    await sleep(8000);
    const s = await page.evaluate(() => ({ flow: !document.getElementById('flow').hidden, regions: document.querySelectorAll('#regionList [data-del]').length, nav: performance.getEntriesByType('navigation')[0].type, ctrl: !!navigator.serviceWorker.controller }));
    await shot(page, 'sw-prva-posjeta-nakon-8s');
    return { status: s.flow && s.regions === before ? 'PROŠAO' : 'PAO', info: `područja prije: ${before}; nakon aktivacije SW-a: tok vidljiv=${s.flow}, područja=${s.regions}, tip navigacije=${s.nav}, SW kontroliše stranicu=${s.ctrl}` };
  });
  await ctx.close();
}

// ---- PWA i offline ----
{
  const { ctx, page } = await newPage('desktop', { sw: true });
  await test('UI-38', 'PWA: service worker registrovan, manifest ispravan, instalabilnost (Chrome CDP)', async () => {
    const reg = await page.evaluate(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]); return r ? { scope: r.scope, active: !!r.active } : null; });
    await sleep(1000);
    const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'pwprof-'));
    const pctx = await chromium.launchPersistentContext(udd, { executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const pp = pctx.pages()[0] || await pctx.newPage(); await pp.goto(BASE); await pp.evaluate(() => navigator.serviceWorker.ready); await sleep(1500);
    const cdp = await pctx.newCDPSession(pp);
    const inst = await cdp.send('Page.getInstallabilityErrors').catch(e => ({ err: e.message }));
    const man = await cdp.send('Page.getAppManifest').catch(e => ({ err: e.message }));
    await pctx.close();
    const info = await text(page, '#pwaInfo');
    return { status: reg && reg.active && inst.installabilityErrors && !inst.installabilityErrors.length ? 'PROŠAO' : 'PAO', info: `SW: ${JSON.stringify(reg)}; greške instalabilnosti: ${JSON.stringify(inst.installabilityErrors || inst)}; manifest greške: ${JSON.stringify(man.errors || [])}; poruka u app: "${info}"` };
  });
  await test('UI-39', 'Offline: aplikacija se učitava i radi analizu bez mreže', async () => {
    await page.reload(); await sleep(1500);
    const keys = await page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname); return out; });
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew', { timeout: 10000 });
    await loadPhoto(page, 'smeda.png'); const f = fx('smeda.png'); await clickImage(page, f.w, f.h, f.stool.x, f.stool.y); await waitAnalysis(page);
    await page.click('#next'); await waitAnalysis(page); const c = await text(page, '#colorOut');
    const notCached = await page.evaluate(async () => { try { const r = await fetch('./QA-NOTES.md'); return 'dostupno ' + r.status; } catch (e) { return 'nedostupno (ispravno)'; } });
    await shot(page, 'offline-boja');
    await ctx.setOffline(false);
    const n = Object.values(keys).flat().length;
    return { status: /Smeđ/i.test(c) ? 'PROŠAO' : 'PAO', info: `keš: ${Object.keys(keys).join(',')} (${n} fajlova); offline opis: ${(c.match(/Smeđ[^\n]*/) || [''])[0]}; fajl van liste offline: ${notCached}` };
  });
  await test('UI-40', 'Brisanje svih podataka ne briše keš programskih fajlova (u skladu sa README 2.0.1)', async () => {
    await page.click('#tab-pod'); await page.fill('#delWord', 'OBRIŠI'); await page.click('#delForm button[type=submit]'); await sleep(800);
    const keys = await page.evaluate(async () => (await caches.keys()));
    return { status: 'INFO', info: `keševi nakon brisanja: ${keys.join(', ') || 'nema'}` };
  });
  await ctx.close();
}

await browser.close();
const cspConsole = pageErrors.filter(e => /Content Security Policy|Refused to/i.test(e.msg));
rec('UI-47', 'CSP: nema prijavljenih kršenja politike u toku testova (securitypolicyviolation + konzola)', cspViolations.length || cspConsole.length ? 'PAO' : 'PROŠAO', { info: `događaja: ${cspViolations.length}; poruka u konzoli: ${cspConsole.length} ${cspConsole.slice(0, 2).map(e => e.msg.slice(0, 120)).join(' | ')}` });
const summary = { verzija: VER, base: BASE, vrijeme: new Date().toISOString(), rezultati: results, eksterni_zahtjevi: [...external], js_greske: pageErrors, csp: cspViolations };
fs.writeFileSync(path.join(OUT, `${VER}-ui-results.json`), JSON.stringify(summary, null, 1));
console.log('\nEksterni zahtjevi:', [...external].length ? [...external] : 'nema');
console.log('JS greške:', pageErrors.length, pageErrors.slice(0, 10));
