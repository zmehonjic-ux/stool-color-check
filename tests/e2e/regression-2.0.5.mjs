// Regresioni testovi za 2.0.5: svaki reprodukuje jedan problem prijavljen za 2.0.4.
// Pokreću se NEPROMIJENJENI nad 2.0.4 (očekuje se da potvrđeni problemi PADNU) i nad 2.0.5 (moraju PROĆI).
// Upotreba: PW_NODE_MODULES=... node regresija-2.0.5.mjs <baseURL> <oznaka> <izlaz> <fixtures> <folder_aplikacije>
// <folder_aplikacije> služi za Node dio (geometry.js se uvozi direktno). Sintetički podaci; nije klinička validacija.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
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
const [BASE, VER, OUT, FIX, APPDIR] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const fixtures = JSON.parse(fs.readFileSync(path.join(FIX, 'fixtures.json'), 'utf8'));
const fx = n => fixtures.find(f => f.name === n);
const results = []; const pageErrors = [];
const rec = (id, name, status, info = '') => { results.push({ id, name, status, info }); console.log(`${status.padEnd(7)} ${id} ${name}${info ? ' :: ' + info : ''}`); };
async function test(id, name, fn) { try { const r = await fn(); rec(id, name, r.pass ? 'PROŠAO' : 'PAO', r.info); } catch (e) { rec(id, name, 'PAO', 'izuzetak: ' + String(e.message || e).split('\n')[0]); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Node dio: polygonIsSimple (tačka 5) ----------
const G = await import(pathToFileURL(path.join(APPDIR, 'js/geometry.js')).href);
const P = a => a.map(([x, y]) => ({ x, y }));
const polyCases = [
  ['kvadrat (jednostavan)', P([[0, 0], [10, 0], [10, 10], [0, 10]]), true],
  ['kvadrat u smjeru kazaljke (jednostavan)', P([[0, 0], [0, 10], [10, 10], [10, 0]]), true],
  ['kolinearni uzastopni vrhovi na istoj ivici (jednostavan)', P([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]]), true],
  ['uzastopno ponovljena tačka (jednostavan poslije uklanjanja duplikata)', P([[0, 0], [0, 0], [10, 0], [10, 10], [0, 10]]), true],
  ['zadnja tačka = prva (jednostavan)', P([[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]), true],
  ['leptir: pravi presjek ivica', P([[0, 0], [10, 10], [10, 0], [0, 10]]), false],
  ['ponovljen nesusjedni vrh (osmica koja se dodiruje u tački)', P([[0, 0], [10, 0], [5, 5], [10, 10], [0, 10], [5, 5]]), false],
  ['vrh dodiruje unutrašnjost nesusjedne ivice (T-dodir)', P([[0, 0], [10, 0], [10, 10], [5, 0], [0, 10]]), false],
  ['kolinearno preklapanje nesusjednih ivica', P([[0, 0], [10, 0], [10, 10], [4, 10], [6, 0], [2, 0]]), false],
  ['šiljak: susjedne ivice idu jedna preko druge', P([[0, 0], [10, 0], [10, 10], [10, 5], [0, 10]]), false],
  ['degenerisan: sve tačke na pravoj', P([[0, 0], [5, 0], [10, 0]]), false],
  ['degenerisan: dvije tačke', P([[0, 0], [5, 5]]), false],
  ['degenerisan: tri iste tačke', P([[3, 3], [3, 3], [3, 3]]), false],
];
for (const [name, pts, want] of polyCases) {
  await test('R5', `polygonIsSimple: ${name} → ${want ? 'jednostavan' : 'nije jednostavan'}`, async () => { const got = G.polygonIsSimple(pts); return { pass: got === want, info: `dobijeno ${got}` }; });
}

// ---------- Preglednik ----------
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function newPage(init) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: __L, serviceWorkers: 'block' });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(400);
  return { ctx, page };
}
const text = (page, sel) => page.$eval(sel, e => e.innerText).catch(() => '');
async function clickImage(page, iw, ih, ix, iy) {
  await page.$eval('#cv', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const { cw, ch, b } = await page.evaluate(() => { const cv = document.getElementById('cv'); return { cw: cv.clientWidth, ch: cv.clientHeight, b: cv.getBoundingClientRect().toJSON() }; });
  const s = Math.min(cw / iw, ch / ih), ox = -(cw / s - iw) / 2, oy = -(ch / s - ih) / 2;
  await page.mouse.click(b.left + (ix - ox) * s, b.top + (iy - oy) * s);
}
async function loadPhoto(page, file) {
  await page.click('#tab-nova');
  if (await page.$eval('#flow', e => !e.hidden)) await page.click('#restart');
  await page.setInputFiles('#sPick', path.join(FIX, file));
  await page.waitForSelector('#phWork:not([hidden])', { timeout: 30000 });
  await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(400);
}
const waitAnalysis = async page => { await sleep(400); await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(200); };
const SPREAD = f => [[379, 372], [432, 331], [586, 352]].map(([x, y]) => ({ x: Math.round(x * f.w / 960), y: Math.round(y * f.h / 680) }));
async function enableDiary(page) { await page.click('#tab-pod'); if (!(await page.isChecked('#sDiary'))) await page.click('#sDiary'); await sleep(200); }
const rawDB = page => page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const db = r.result; const tx = db.transaction(['entries', 'meta']); const a = tx.objectStore('entries').getAll(), b = tx.objectStore('meta').getAll(); tx.oncomplete = () => { db.close(); res({ entries: a.result, meta: b.result }); }; }; r.onerror = () => rej(r.error); }));
const OLD = id => ({ schema: 2, id, ts: Date.now() - 864e5, date: new Date(Date.now() - 864e5).toISOString().slice(0, 10), time: '09:00', source: 'provjera', color: { source: 'foto', grade: 'dobar', cats: ['smeda'], regions: [{ cat: 'smeda', grade: 'dobar', hex: '#754625', lab: { L: 34.6, a: 17.1, b: 28.2 } }] }, bristol: 4, answers: { e_bleed: 'ne', e_vomit: 'ne', e_faint: 'ne', e_shock: 'ne', e_pain: 'ne' }, ext: { notes: 'privatna bilješka ' + id }, level: 0, kind: 'uobicajeno_foto', edited: false });

// R1: brisanje zapisa mora ukloniti i kopiju u internoj rezervnoj kopiji migracije i u dnevniku migracije.
{
  const { ctx, page } = await newPage();
  await test('R1', 'Brisanje pojedinačnog zapisa uklanja ga iz svih internih skladišta (entries, backup-before-rules-*, migrations)', async () => {
    const r = await page.evaluate(async (olds) => {
      const S = await import('./js/store.js');
      const { store } = await S.openStore();
      for (const e of olds) await store.put(e);
      const m = await S.migrateStore(store, 'odrasla');
      await store.del('stari-A');
      return { m };
    }, [OLD('stari-A'), OLD('stari-B')]);
    const db = await rawDB(page);
    const blob = JSON.stringify(db);
    const inEntries = db.entries.some(e => e.id === 'stari-A');
    const backups = db.meta.filter(x => /^backup-before-rules-/.test(x.k));
    const inBackup = backups.some(b => JSON.stringify(b.v).includes('stari-A'));
    const inLog = db.meta.filter(x => x.k === 'migrations').some(b => JSON.stringify(b.v).includes('stari-A'));
    const otherKept = db.entries.some(e => e.id === 'stari-B') && backups.some(b => JSON.stringify(b.v).includes('stari-B'));
    const noteLeft = blob.includes('privatna bilješka stari-A');
    return { pass: !inEntries && !inBackup && !inLog && !noteLeft && otherKept, info: `migracija: ${JSON.stringify(r.m)}; u entries: ${inEntries}; u rezervnoj kopiji: ${inBackup}; u dnevniku migracije: ${inLog}; tekst bilješke ostao u bazi: ${noteLeft}; drugi zapis sačuvan i u kopiji: ${otherKept}` };
  });
  await ctx.close();
}
// R1b: isto kroz interfejs (dugme Obriši u Istoriji).
{
  const { ctx, page } = await newPage();
  await test('R1b', 'Brisanje kroz Istoriju (dugme „Obriši“ dva puta) ne ostavlja zapis u rezervnoj kopiji migracije', async () => {
    await page.evaluate(olds => new Promise(res => { const r = indexedDB.open('provjera-stolice', 1); r.onsuccess = () => { const db = r.result; const tx = db.transaction(['entries', 'meta'], 'readwrite'); for (const e of olds) tx.objectStore('entries').put(e); tx.objectStore('meta').put({ k: 'settings', v: { diary: true } }); tx.oncomplete = () => { db.close(); res(); }; }; }), [OLD('ui-A')]);
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(700);
    const before = await rawDB(page);
    const hadBackup = before.meta.some(x => /^backup-before-rules-/.test(x.k) && JSON.stringify(x.v).includes('ui-A'));
    await page.click('#tab-ist'); await sleep(300);
    const b = await page.$('#istList [data-delete="ui-A"]'); if (!b) return { pass: false, info: 'nema dugmeta za brisanje' };
    await b.click(); await sleep(100); await (await page.$('#istList [data-delete="ui-A"]')).click(); await sleep(600);
    const db = await rawDB(page);
    const left = JSON.stringify(db).includes('ui-A');
    return { pass: hadBackup && !left, info: `rezervna kopija prije brisanja sadržavala zapis: ${hadBackup}; poslije brisanja ijedan trag id-ja u bazi: ${left}` };
  });
  await ctx.close();
}

// R2: zastarjeli K-means rezultat
const DELAY_KM = `(() => { const pm = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, t) { if (m && m.type === 'kmeans') { setTimeout(() => pm.call(this, m, t), 1500); return; } return pm.call(this, m, t); }; })();`;
async function toColor(page, f) {
  await loadPhoto(page, f.name);
  for (const p of SPREAD(f)) await clickImage(page, f.w, f.h, p.x, p.y);
  await waitAnalysis(page); await page.click('#next'); await waitAnalysis(page);
  await page.$eval('#kmBtn', b => b.closest('details').open = true);
}
const kmShown = page => page.$eval('#kmOut', e => e.querySelectorAll('.clusters li').length).catch(() => 0);
const confirmOne = (page, id, v) => page.evaluate(([id, v]) => { const el = document.querySelector(`#colorOut input[name="stool_${id}"][value="${v}"]`); el && el.click(); }, [id, v]);
{
  const { ctx, page } = await newPage(DELAY_KM);
  const f = fx('smeda.png');
  await test('R2a', 'K-means: rezultat koji stigne POSLIJE promjene potvrde područja se odbacuje (ne prikazuje se za stare podatke)', async () => {
    await toColor(page, f);
    await page.click('#kmBtn'); await sleep(200);
    await confirmOne(page, 1, 'ne'); await sleep(2500);
    const n = await kmShown(page);
    return { pass: n === 0, info: `prikazano grupa nakon promjene (rezultat zakašnjelog izračuna): ${n}` };
  });
  await ctx.close();
}
{
  const { ctx, page } = await newPage();
  const f = fx('smeda.png');
  const steps = [
    ['potvrda područja', async page => { await confirmOne(page, 2, 'da'); await sleep(300); }],
    ['veličina kruga', async page => { await page.click('#steps [data-step="0"]'); await sleep(200); await page.click('#rList [data-sel]').catch(() => {}); await page.evaluate(() => { const r = document.getElementById('radius'); r.value = '6'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }); await waitAnalysis(page); await page.click('#steps [data-step="1"]'); await waitAnalysis(page); }],
    ['novo područje', async page => { await page.click('#steps [data-step="0"]'); await sleep(200); await clickImage(page, f.w, f.h, Math.round(500 * f.w / 960), Math.round(345 * f.h / 680)); await waitAnalysis(page); await page.click('#steps [data-step="1"]'); await waitAnalysis(page); }],
    ['referenca (balans bijele)', async page => { await page.click('#steps [data-step="0"]'); await sleep(200); await page.click('#mRef'); await clickImage(page, f.w, f.h, f.white.x, f.white.y); await page.click('#mMark'); await waitAnalysis(page); await page.click('#steps [data-step="1"]'); await waitAnalysis(page); }],
  ];
  for (const [what, act] of steps) {
    await test('R2b', `K-means: prikazani rezultat se poništava pri promjeni: ${what}`, async () => {
      if (!(await page.$('#kmBtn'))) await toColor(page, f);
      await page.$eval('#kmBtn', b => b.closest('details').open = true);
      await page.click('#kmBtn'); await sleep(800);
      const before = await kmShown(page);
      await act(page);
      if (await page.$('#kmBtn')) await page.$eval('#kmBtn', b => b.closest('details').open = true);
      const after = await kmShown(page);
      return { pass: before > 0 && after === 0, info: `grupa prije promjene: ${before}; poslije: ${after}` };
    });
  }
  await ctx.close();
}

// R3: geometrijski obuhvat ≠ uzorkovani ≠ prihvaćeni pikseli
{
  const { ctx, page } = await newPage();
  const f = fx('smeda.png');
  await test('R3', 'Pokrivenost: geometrijski obuhvaćeni, stvarno uzorkovani i prihvaćeni pikseli su odvojeni; geometrija se ne naziva „analiziranom“ površinom', async () => {
    await loadPhoto(page, f.name);
    await page.evaluate(() => { const r = document.getElementById('radius'); r.value = '10'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    await clickImage(page, f.w, f.h, f.stool.x, f.stool.y); await waitAnalysis(page);
    await page.click('#next'); await waitAnalysis(page);
    const geo = await text(page, '#secCoverage');
    const saysAnalyzed = /Analizirano je/i.test(geo);
    const hasSampled = await page.$('#geoSampled') != null, hasAccepted = await page.$('#geoAccepted') != null;
    const nums = await page.evaluate(() => { const c = window.__geoDebug; return c || null; });
    return { pass: !saysAnalyzed && hasSampled && hasAccepted, info: `tekst: "${geo.replace(/\s+/g, " ").slice(0, 1400)}"` };
  });
  await ctx.close();
}

// R4: ponovno čuvanje izmijenjenog zapisa ne smije izgubiti history/edited/orig/algo
{
  const { ctx, page } = await newPage();
  await enableDiary(page);
  const f = fx('smeda.png');
  await test('R4', 'Ponovno čuvanje provjere poslije izmjene zapisa u Istoriji čuva history, oznaku izmjene, created i verziju algoritma', async () => {
    await loadPhoto(page, f.name);
    for (const p of SPREAD(f)) await clickImage(page, f.w, f.h, p.x, p.y);
    await waitAnalysis(page); await page.click('#next'); await waitAnalysis(page);
    await page.click('#next'); await page.click('#bris [data-b="4"]'); await page.click('#next');
    await page.evaluate(() => { for (const i of document.querySelectorAll('#symOut input[type=radio]')) if (i.value === 'ne') i.click(); });
    await page.click('#next'); await sleep(300); await page.click('#saveBtn'); await sleep(700);
    const e1 = (await rawDB(page)).entries[0];
    await page.click('#tab-ist'); await sleep(300);
    await page.click(`#istList [data-edit="${e1.id}"]`); await sleep(300);
    await page.selectOption('#eColor', 'crna'); await page.click('#dlgForm button[type=submit], #dlgForm .pri'); await sleep(700);
    const e2 = (await rawDB(page)).entries.find(e => e.id === e1.id);
    await page.click('#tab-nova'); await sleep(300);
    await page.click('#steps [data-step="2"]'); await sleep(300);
    await page.click('#bris [data-b="5"]'); await sleep(200);
    await page.click('#steps [data-step="4"]'); await sleep(300);
    const dis = await page.$eval('#saveBtn', b => b.disabled);
    if (!dis) { await page.click('#saveBtn'); await sleep(700); }
    const e3 = (await rawDB(page)).entries.find(e => e.id === e1.id);
    const h2 = (e2.history || []).length, h3 = (e3.history || []).length;
    const pass = !dis && e2.edited === true && h2 >= 1 && h3 >= h2 && e3.edited === true && JSON.stringify(e3.created) === JSON.stringify(e1.created) && e3.algo && e3.algo.app;
    return { pass, info: `poslije izmjene: edited=${e2.edited}, history=${h2}; poslije ponovnog čuvanja: edited=${e3.edited}, history=${h3}, created ${JSON.stringify(e3.created)}, algo ${JSON.stringify(e3.algo)}; dugme za čuvanje onemogućeno: ${dis}` };
  });
  await ctx.close();
}

// R6: uspjeh tek nakon potvrde cijele transakcije (ubrizgana greška: transakcija se prekine poslije uspješnog zahtjeva)
{
  const { ctx, page } = await newPage();
  for (const [what, call] of [['put (čuvanje zapisa)', 'put'], ['del (brisanje zapisa)', 'del'], ['setMeta (podešavanja)', 'setMeta']]) {
    await test('R6', `IndexedDB ${what}: ako se transakcija prekine poslije uspješnog pojedinačnog zahtjeva, operacija se prijavljuje kao neuspješna i podaci se ne mijenjaju`, async () => {
      const r = await page.evaluate(async (call) => {
        const S = await import('./js/store.js');
        const { store } = await S.openStore();
        await store.put({ schema: 3, id: 'r6-postoji', ts: Date.now(), date: '2026-12-15', time: '10:00', source: 'provjera', color: { source: 'nema', cats: [] }, answers: {}, ext: {} });
        const P = IDBObjectStore.prototype, orig = { put: P.put, delete: P.delete };
        const wrap = name => function (...a) { const req = orig[name].apply(this, a); const tx = this.transaction; req.addEventListener('success', () => { try { tx.abort(); } catch (e) { /* */ } }); return req; };
        P.put = wrap('put'); P.delete = wrap('delete');
        let outcome;
        try {
          if (call === 'put') await store.put({ schema: 3, id: 'r6-novi', ts: Date.now(), date: '2026-12-15', time: '10:00', source: 'provjera', color: { source: 'nema', cats: [] }, answers: {}, ext: {} });
          else if (call === 'del') await store.del('r6-postoji');
          else await store.setMeta('r6-meta', { x: 1 });
          outcome = 'uspjeh prijavljen';
        } catch (e) { outcome = 'greška prijavljena: ' + (e && (e.name || e.message)); }
        P.put = orig.put; P.delete = orig.delete;
        const all = (await store.all()).map(e => e.id); const meta = await store.getMeta('r6-meta');
        await store.del('r6-postoji').catch(() => {});
        return { outcome, all, meta: meta === undefined ? null : meta };
      }, call);
      const stateUnchanged = call === 'put' ? !r.all.includes('r6-novi') : call === 'del' ? r.all.includes('r6-postoji') : r.meta === null;
      return { pass: r.outcome.startsWith('greška') && stateUnchanged, info: `${r.outcome}; stanje baze nepromijenjeno: ${stateUnchanged}` };
    });
  }
  await ctx.close();
}

await browser.close();
const pass = results.filter(r => r.status === 'PROŠAO').length;
fs.writeFileSync(path.join(OUT, `regresija-${VER}.json`), JSON.stringify({ verzija: VER, base: BASE, vrijeme: new Date().toISOString(), rezultati: results, js_greske: pageErrors }, null, 1));
console.log(`\n${VER}: ${pass} od ${results.length} PROŠAO. JS greške: ${pageErrors.length}`, pageErrors.slice(0, 5));
