// UI testovi NOVIH funkcija 2.0.4 (Playwright + Chrome). Pomoćne funkcije su iste kao u ui-tests.mjs.
// Upotreba: node ui-tests.mjs <baseURL> <oznaka_verzije> <izlazni_folder> <folder_sa_fixture_fajlovima>
// Aplikacija se servira lokalno (npr. http-server -c-1). Ništa se ne šalje van localhosta.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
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

const cdpHeap = async (page) => { const s = await page.context().newCDPSession(page); await s.send('HeapProfiler.collectGarbage'); await s.send('Performance.enable'); const m = await s.send('Performance.getMetrics'); await s.detach(); const g = k => (m.metrics.find(x => x.name === k) || {}).value; return { heapMB: +(g('JSHeapUsedSize') / 1048576).toFixed(1), nodes: g('Nodes') }; };
const chromeRSS = () => { try { return +(execFileSync('bash', ['-c', "ps -C chrome -o rss= | awk '{s+=$1} END {print s}'"], { encoding: 'utf8' }).trim() / 1024).toFixed(0); } catch (e) { return null; } };
const geoText = page => text(page, '#geoOut');
const pctOf = (s, re) => { const m = s.match(re); return m ? parseFloat(m[1].replace('.', '').replace(',', '.')) : null; };
const canvasPx = (page, fx, fy) => page.evaluate(([fx, fy]) => { const c = document.getElementById('cv'); const g = c.getContext('2d'); return [...g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data].slice(0, 3); }, [fx, fy]);
const perf = {};

// ===================================================================
{
  const { ctx, page } = await newPage('desktop');
  await enableDiary(page);
  const f = fx('smeda.png');
  await test('UI-49', 'Geometrija: unija krugova, preklapanje i udio fotografije se prikazuju i mijenjaju kad se krugovi preklope', async () => {
    await loadPhoto(page, f.name);
    for (const p of SPREAD(f)) await clickImage(page, f.w, f.h, p.x, p.y);
    await waitAnalysis(page);
    const g1 = await geoText(page);
    // Četvrti krug blizu prvog (preklapanje), ali dovoljno daleko da se ne izabere postojeći krug.
    const p0 = SPREAD(f)[0]; const rr = await page.evaluate(() => 0); await clickImage(page, f.w, f.h, p0.x + Math.round(f.w * 0.025), p0.y); await waitAnalysis(page);
    const g2 = await geoText(page);
    const ph1 = pctOf(g1, /(?:Analizirano je|geometrijski obuhvataju) ([\d.,]+) %/), ov1 = pctOf(g1, /Preklapanje: ([\d.,]+) %/), ph2 = pctOf(g2, /(?:Analizirano je|geometrijski obuhvataju) ([\d.,]+) %/), ov2 = pctOf(g2, /Preklapanje: ([\d.,]+) %/);
    await shot(page, 'geometrija-4-kruga');
    const ok = ph1 > 0 && ov1 === 0 && ov2 > 0 && ph2 > ph1 && ph2 < ph1 * 4 / 3;
    return { status: ok ? 'PROŠAO' : 'PAO', info: `3 odvojena kruga: ${ph1} % fotografije, preklapanje ${ov1} % | + 4. krug preko 1.: ${ph2} %, preklapanje ${ov2} % (unija raste manje od zbira)` };
  });
  await test('UI-50', 'Poligon: označavanje, zatvaranje, uklanjanje tačke i brisanje; pokrivenost objekta se prikazuje kao eksperimentalna', async () => {
    await page.click('#mPoly'); await sleep(100);
    const P = [[300, 300], [650, 280], [700, 420], [320, 440]].map(([x, y]) => ({ x: Math.round(x * f.w / 960), y: Math.round(y * f.h / 680) }));
    for (const p of P) await clickImage(page, f.w, f.h, p.x, p.y);
    const i1 = await text(page, '#polyInfo');
    await page.click('#polyUndo'); const i2 = await text(page, '#polyInfo');
    await clickImage(page, f.w, f.h, P[3].x, P[3].y);
    await page.keyboard.press('Escape').catch(() => {});
    await page.click('#polyDone').catch(() => {}); await sleep(300);
    const i3 = await text(page, '#polyInfo'), g = await geoText(page);
    await shot(page, 'poligon-zatvoren');
    const obj = pctOf(g, /obuhvataju ([\d.,]+) % površine koju ste ogradili/);
    const ok = /Broj tačaka: 4/.test(i1) && /Broj tačaka: 3/.test(i2) && /zatvorena/.test(i3) && obj > 0 && obj < 100;
    return { status: ok ? 'PROŠAO' : 'PAO', info: `"${i1}" → poslije uklanjanja "${i2}" → "${i3}"; objekat: ${obj} %` };
  });
  await test('UI-51', 'Poluprovidni sloj: dugme mijenja aria-pressed, neanalizirani dio se zatamnjuje, analizirani ostaje iste boje', async () => {
    await page.click('#mMark');
    const before = await canvasPx(page, 0.2, 0.25); const a1 = await page.$eval('#ovlBtn', b => b.getAttribute('aria-pressed'));
    await page.click('#ovlBtn'); await sleep(200);
    const after = await canvasPx(page, 0.2, 0.25); const a2 = await page.$eval('#ovlBtn', b => b.getAttribute('aria-pressed'));
    await shot(page, 'sloj-iskljucen'); await page.click('#ovlBtn'); await sleep(200); await shot(page, 'sloj-ukljucen');
    const darker = before.reduce((a, b) => a + b, 0) < after.reduce((a, b) => a + b, 0);
    return { status: a1 === 'true' && a2 === 'false' && darker ? 'PROŠAO' : 'PAO', info: `tačka slike van krugova sa slojem ${before} / bez sloja ${after}; aria-pressed ${a1} → ${a2}` };
  });
  await test('UI-52', 'Statistika boje: percentili P5–P95, IQR, medijane, disperzija, histogram nijansi i napomena da to nisu vjerovatnoće', async () => {
    await page.click('#next'); await waitAnalysis(page); await confirmAll(page, 'da'); await sleep(300);
    await page.evaluate(() => document.querySelectorAll('#colorOut details').forEach(d => d.open = true)); await sleep(100);
    const t = await text(page, '#colorOut');
    await shot(page, 'statistika-boje');
    const need = ['P5', 'P25', 'P50', 'P75', 'P95', 'IQR', 'Medijana CIELAB', 'Robusna disperzija', 'Dominantna nijansa', 'ne vjerovatnoće'];
    const miss = need.filter(k => !t.includes(k));
    return { status: miss.length ? 'PAO' : 'PROŠAO', info: miss.length ? 'nedostaje: ' + miss.join(', ') : 'svi elementi prisutni; ' + ((t.match(/CIEDE2000 između područja[\s\S]{0,160}/) || [''])[0]).replace(/\s+/g, ' ').slice(0, 160) };
  });
  await test('UI-53', 'K-means (eksperimentalno): isti ulaz daje isti izlaz; ne mijenja opis boje ni preporuku', async () => {
    const colorBefore = await text(page, '#colorOut .rname');
    await page.click('#kmBtn'); await page.waitForFunction(() => /grupe|grupa|Grupa/.test(document.getElementById('kmOut').innerText), null, { timeout: 20000 }); const k1 = await text(page, '#kmOut');
    await page.click('#kmBtn'); await sleep(300); await page.waitForFunction(() => /Grupa/.test(document.getElementById('kmOut').innerText), null, { timeout: 20000 }); const k2 = await text(page, '#kmOut');
    await page.evaluate(() => document.getElementById('kmOut').scrollIntoView()); await shot(page, 'kmeans');
    const colorAfter = await text(page, '#colorOut .rname');
    return { status: k1 === k2 && colorBefore === colorAfter && /Ne utiče/.test(k1) ? 'PROŠAO' : 'PAO', info: k1.split('\n').slice(0, 3).join(' / ').slice(0, 200) };
  });
  await test('UI-54', 'G-19: poslije čuvanja, zamjena fotografije pa ponovno čuvanje pravi NOVI zapis (dva različita id-ja)', async () => {
    await page.click('#next'); await page.click('#bris [data-b="4"]'); await page.click('#next'); await answerAll(page, 'ne'); await page.click('#next'); await sleep(300);
    await page.click('#saveBtn'); await sleep(700);
    const e1 = await dbEntries(page);
    await page.click('#steps [data-step="0"]'); await sleep(200);
    await page.setInputFiles('#fReplace', path.join(FIX, 'crna.jpg')); await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(300);
    const fc = fx('crna.jpg'); await clickImage(page, fc.w, fc.h, fc.stool.x, fc.stool.y); await waitAnalysis(page);
    await page.click('#steps [data-step="4"]'); await sleep(300);
    const saveDisabled = await page.$eval('#saveBtn', b => b.disabled);
    if (!saveDisabled) { await page.click('#saveBtn'); await sleep(700); }
    const e2 = await dbEntries(page);
    const ids = new Set(e2.map(e => e.id));
    return { status: e1.length === 1 && e2.length === 2 && ids.size === 2 ? 'PROŠAO' : 'PAO', info: `zapisa poslije 1. čuvanja: ${e1.length}; poslije zamjene fotografije i 2. čuvanja: ${e2.length}; različitih id-jeva: ${ids.size}; boje: ${e2.map(e => e.color.cats.join('+')).join(' | ')}` };
  });
  await ctx.close();
}

// Istovremene asinhrone operacije
{
  const { ctx, page } = await newPage('desktop');
  await test('UI-55', 'Istovremene operacije: nova fotografija dok traje analiza, brzi klikovi, dvostruki K-means, prelazak koraka — bez grešaka, ostaje posljednja fotografija', async () => {
    const errs0 = pageErrors.length;
    await goStart(page);
    await page.setInputFiles('#sPick', path.join(FIX, 'velika-6000x4500.jpg'));
    await sleep(50);
    await page.setInputFiles('#fReplace', path.join(FIX, 'smeda.png')).catch(() => {});
    await page.waitForSelector('#phWork:not([hidden])', { timeout: 60000 });
    await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 }); await sleep(300);
    const f = fx('smeda.png');
    const dims = await page.evaluate(() => { const c = document.getElementById('cv'); return document.getElementById('imgInfo') ? document.getElementById('imgInfo').innerText : ''; });
    await Promise.all(SPREAD(f).map(p => clickImage(page, f.w, f.h, p.x, p.y)));
    await page.click('#next').catch(() => {}); await page.click('#steps [data-step="0"]').catch(() => {}); await page.click('#next').catch(() => {});
    await waitAnalysis(page); await confirmAll(page, 'da');
    await Promise.all([page.click('#kmBtn'), page.click('#kmBtn')]).catch(() => {});
    await page.waitForFunction(() => /Grupa/.test(document.getElementById('kmOut').innerText), null, { timeout: 20000 }).catch(() => {});
    const busy = await page.$eval('#busy', b => b.hidden);
    const cat = await text(page, '#colorOut .rname');
    const newErr = pageErrors.slice(errs0);
    return { status: busy && !newErr.length && /Smeđ/.test(cat) ? 'PROŠAO' : 'PAO', info: `indikator rada skriven: ${busy}; kategorije: ${cat.replace(/\n/g, ' ').slice(0, 80)}; novih JS grešaka: ${newErr.length} ${newErr.slice(0, 2).map(e => e.msg).join(' | ')}` };
  });
  await ctx.close();
}

// Velike fotografije, memorija i oslobađanje memorije
for (const noResize of [false, true]) {
  const { ctx, page } = await newPage('desktop', noResize ? { init: 'window.__NO_RESIZE = true;' } : {});
  const id = noResize ? 'UI-56b' : 'UI-56';
  await test(id, `Velika fotografija 6000×4500 (${noResize ? 'stari put: puna dekodiranje pa umanjenje' : 'umanjeno dekodiranje 2.0.4'}): vrijeme, radna veličina, memorija`, async () => {
    const h0 = await cdpHeap(page), r0 = chromeRSS();
    // Vršna memorija: RSS svih Chrome procesa se uzorkuje svakih 40 ms dok traje učitavanje.
    let peak = r0; const timer = setInterval(() => { const v = chromeRSS(); if (v > peak) peak = v; }, 40);
    const t0 = Date.now();
    await loadPhoto(page, 'velika-6000x4500.jpg');
    const ms = Date.now() - t0; clearInterval(timer);
    const wh = await page.evaluate(() => { const i = document.getElementById('imgInfo'); return i ? i.innerText : ''; });
    const h1 = await cdpHeap(page), r1 = chromeRSS();
    perf[id] = { ms, heap0: h0.heapMB, heap1: h1.heapMB, rss0: r0, rss1: r1, rssPeak: peak };
    return { status: 'PROŠAO', info: `učitavanje i analiza ${ms} ms; JS heap ${h0.heapMB} → ${h1.heapMB} MB; RSS svih Chrome procesa ${r0} → ${r1} MB, vršno ${peak} MB (+${peak - r0}) ${wh ? '; ' + wh.slice(0, 80) : ''}` };
  });
  if (!noResize) await test('UI-57', 'Oslobađanje memorije: 6 uzastopnih novih provjera sa velikom fotografijom — JS heap i DOM čvorovi ne rastu iz ciklusa u ciklus', async () => {
    const series = [];
    for (let i = 0; i < 6; i++) { await loadPhoto(page, 'velika-6000x4500.jpg'); const f = fx('velika-6000x4500.jpg'); await clickImage(page, f.w, f.h, f.stool.x, f.stool.y); await waitAnalysis(page); const h = await cdpHeap(page); series.push({ heap: h.heapMB, nodes: h.nodes, rss: chromeRSS() }); }
    perf['UI-57'] = series;
    const growth = series[5].heap - series[1].heap, nodeGrowth = series[5].nodes - series[1].nodes;
    return { status: growth < 5 && nodeGrowth < 500 ? 'PROŠAO' : 'NALAZ', info: `JS heap po ciklusu: ${series.map(s => s.heap).join(', ')} MB; DOM čvorovi: ${series.map(s => s.nodes).join(', ')}; RSS: ${series.map(s => s.rss).join(', ')} MB` };
  });
  await ctx.close();
}

// Migracija sa prikazom u interfejsu (zapis kakav je pravila 2.0.1, upisan direktno u IndexedDB)
{
  const { ctx, page } = await newPage('desktop');
  await test('UI-58', 'Migracija u interfejsu: obavještenje, istorija promjene preporuke i prvobitna preporuka u detaljima zapisa', async () => {
    await page.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice', 1); r.onupgradeneeded = () => {}; r.onsuccess = () => { const db = r.result; const tx = db.transaction(['entries', 'meta'], 'readwrite');
      tx.objectStore('entries').put({ schema: 2, id: 'stari-201', ts: Date.now() - 864e5, date: new Date(Date.now() - 864e5).toISOString().slice(0, 10), time: '09:00', source: 'provjera', color: { source: 'foto', grade: 'dobar', cats: ['smeda'], regions: [{ cat: 'smeda', grade: 'dobar', hex: '#754625', lab: { L: 34.6, a: 17.1, b: 28.2 } }] }, bristol: 4, answers: { e_bleed: 'ne', e_vomit: 'ne', e_faint: 'ne', e_shock: 'ne', e_pain: 'ne' }, ext: {}, level: 0, kind: 'uobicajeno_foto', edited: false });
      tx.objectStore('meta').put({ k: 'settings', v: { diary: true } }); tx.oncomplete = () => { db.close(); res(); }; }; }));
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(600);
    const banner = await text(page, '#migrBanner');
    await shot(page, 'migracija-obavjestenje');
    await page.click('#tab-ist'); await sleep(300);
    const hist = await text(page, '#istList');
    await shot(page, 'migracija-istorija');
    const editBtn = await page.$('#istList [data-edit]');
    let detail = '';
    if (editBtn) { await editBtn.click(); await sleep(300); detail = await text(page, '#eHistory'); await page.$eval('#eHistory', e => e.scrollIntoView({ block: 'center' })); await sleep(200); await (await page.$('#eHistory')).screenshot({ path: path.join(SHOTS, `${VER}-migracija-detalji-zapisa.png`) }); }
    const ok = /provjereni prema pravilima/.test(banner) && /ponovo izračunata/.test(hist) && /0|NEMA PRIJAVLJENIH|uobi/i.test(detail);
    return { status: ok ? 'PROŠAO' : 'PAO', info: `obavještenje: "${banner.slice(0, 110)}" | istorija: ${/ponovo izračunata/.test(hist) ? 'oznaka prisutna' : 'nema oznake'} | detalji: ${detail.replace(/\s+/g, ' ').slice(0, 160)}` };
  });
  await ctx.close();
}

await browser.close();
const cspConsole = pageErrors.filter(e => /Content Security Policy|Refused to/i.test(e.msg));
rec('UI-59', 'Nove funkcije: nema vanjskih mrežnih zahtjeva ni kršenja CSP-a', external.size || cspConsole.length ? 'PAO' : 'PROŠAO', { info: `vanjskih zahtjeva: ${external.size}; CSP poruka: ${cspConsole.length}` });
const summary = { verzija: VER, base: BASE, vrijeme: new Date().toISOString(), rezultati: results, performanse: perf, eksterni_zahtjevi: [...external], js_greske: pageErrors };
fs.writeFileSync(path.join(OUT, `${VER}-ui-204-results.json`), JSON.stringify(summary, null, 1));
console.log(`\n${results.filter(r => r.status === 'PROŠAO').length} od ${results.length} PROŠAO. JS greške: ${pageErrors.length}`, pageErrors.slice(0, 5));
