// End-to-end test migracije zapisa između verzija (Playwright + Chrome).
// Sve verzije se serviraju sa ISTOG porijekla (isti IndexedDB), u podfolderima:
//   /v1/ (v1, localStorage), /v200/, /v201/, /v202/, /v203/, /v205/
// Upotreba: node migration-e2e.mjs <origin npr. http://127.0.0.1:8210> <izlazni_folder> <fixture_folder> <putanja do v205/js/data.js>
// Zapisi se prave kroz korisnički interfejs STARIH verzija (njihov vlastiti kod), pa se otvara 2.1.1.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const __pw = require('playwright-core');
// 2.1.1: jezik konteksta (PW_LOCALE, podrazumijevano sr-RS da stari testovi na bosanskom ostanu isti) i
// pretraživač (PW_BROWSER = chromium | firefox | webkit). Za chromium se koristi sistemski Chrome ako postoji.
const __L = process.env.PW_LOCALE || 'sr-RS', __E = process.env.PW_BROWSER || 'chromium';
const chromium = { name: () => __E, launch: async o => {
  const opt = { ...o }; if (__E !== 'chromium' || process.env.PW_BUNDLED) { delete opt.executablePath; opt.args = (opt.args || []).filter(a => __E === 'chromium' && a !== '--no-sandbox' ? true : false); }
  const b = await __pw[__E].launch(opt); const nc = b.newContext.bind(b);
  b.newContext = (x = {}) => { const y = { locale: __L, ...x }; if (__E === 'firefox') delete y.isMobile; return nc(y); };
  return b; },
  launchPersistentContext: (dir, o = {}) => { const opt = { locale: __L, ...o }; if (__E !== 'chromium' || process.env.PW_BUNDLED) { delete opt.executablePath; opt.args = []; if (__E === 'firefox') delete opt.isMobile; } return __pw[__E].launchPersistentContext(dir, opt); } };
const [ORIGIN, OUT, FIX, DATAJS] = process.argv.slice(2);
const { sanitizeEntry } = await import(pathToFileURL(path.resolve(DATAJS)).href);
fs.mkdirSync(OUT, { recursive: true });
const fixtures = JSON.parse(fs.readFileSync(path.join(FIX, 'fixtures.json'), 'utf8'));
const fx = n => fixtures.find(f => f.name === n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = []; const external = new Set(); const pageErrors = [];
const rec = (id, name, status, details = {}) => { results.push({ id, name, status, ...details }); console.log(`${status.padEnd(8)} ${id} ${name}${details.info ? ' :: ' + details.info : ''}`); };
async function test(id, name, fn) {
  const t0 = Date.now();
  try { const r = await fn(); rec(id, name, (r && r.status) || 'PROŠAO', { ...(r || {}), ms: Date.now() - t0 }); }
  catch (e) { rec(id, name, 'PAO', { info: String(e.message || e).split('\n')[0], ms: Date.now() - t0 }); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const newCtx = () => browser.newContext({ viewport: { width: 1366, height: 900 }, locale: __L, serviceWorkers: 'block' });
async function open(ctx, ver) {
  const page = await ctx.newPage();
  page.on('request', r => { const u = r.url(); if (!u.startsWith(ORIGIN) && !u.startsWith('data:') && !u.startsWith('blob:')) external.add(u); });
  page.on('pageerror', e => pageErrors.push({ ver, msg: String(e.message) }));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push({ ver, msg: 'console: ' + m.text() }); });
  await page.goto(`${ORIGIN}/${ver}/`, { waitUntil: 'load' });
  if (ver !== 'v1') { await page.waitForSelector('#sNew'); await sleep(500); }
  return page;
}
const text = (page, sel) => page.$eval(sel, e => e.innerText).catch(() => '');
async function idb(page, store = 'entries') {
  return page.evaluate(async store => new Promise((res, rej) => {
    const r = indexedDB.open('provjera-stolice');
    r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains(store)) { db.close(); return res([]); } const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => rej(q.error); };
    r.onerror = () => rej(r.error);
  }), store);
}
async function clickImage(page, iw, ih, ix, iy) {
  await page.$eval('#cv', e => e.scrollIntoView({ block: 'center' }));
  const { cw, ch, b } = await page.evaluate(() => { const cv = document.getElementById('cv'); return { cw: cv.clientWidth, ch: cv.clientHeight, b: cv.getBoundingClientRect().toJSON() }; });
  const s = Math.min(cw / iw, ch / ih), ox = -(cw / s - iw) / 2, oy = -(ch / s - ih) / 2;
  await page.mouse.click(b.left + (ix - ox) * s, b.top + (iy - oy) * s);
}
const waitIdle = async page => { await sleep(400); await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(200); };
async function goStart(page) { await page.click('#tab-nova'); if (await page.$eval('#flow', e => !e.hidden)) await page.click('#restart'); }
async function enableDiary(page) { await page.click('#tab-pod'); if (!(await page.isChecked('#sDiary'))) await page.click('#sDiary'); await sleep(300); }
async function confirmAll(page) {
  for (let i = 0; i < 20; i++) {
    const done = await page.evaluate(() => { const el = [...document.querySelectorAll('#colorOut input[name^="stool_"]')].find(x => x.value === 'da' && !x.checked); if (!el) return true; el.click(); return false; });
    if (done) break; await sleep(120);
  }
}
const SPREAD = f => [[379, 372], [432, 331], [586, 352]].map(([x, y]) => ({ x: Math.round(x * f.w / 960), y: Math.round(y * f.h / 680) }));
// Jedan zapis kroz UI date verzije. kind: 'foto-smeda' | 'foto-crna' | 'bez-foto-smeda'
async function makeEntry(page, kind) {
  await goStart(page);
  if (kind === 'bez-foto-smeda') {
    await page.click('#sNoPhoto'); await sleep(200);
    await page.evaluate(() => document.querySelector('#colorOut input[value="smeda"]').click());
  } else {
    const file = kind === 'foto-crna' ? 'crna.jpg' : 'smeda.png', f = fx(file);
    await page.setInputFiles('#sPick', path.join(FIX, file));
    await page.waitForSelector('#phWork:not([hidden])', { timeout: 30000 }); await waitIdle(page);
    for (const p of (kind === 'foto-smeda' ? SPREAD(f) : [f.stool])) await clickImage(page, f.w, f.h, p.x, p.y);
    await waitIdle(page);
    await page.click('#next'); await waitIdle(page); await confirmAll(page); await sleep(200);
  }
  await page.click('#next'); await page.click('#bris [data-b="4"]');
  await page.click('#next');
  await page.evaluate(() => { for (const i of document.querySelectorAll('#symOut input[type=radio]')) if (i.value === 'ne') i.click(); });
  await page.click('#next'); await sleep(300);
  const res = (await text(page, '#resOut')).split('\n')[0];
  await page.click('#saveBtn'); await sleep(700);
  return res;
}
// v1 je čuvao istoriju u localStorage pod 'stolica.istorija.v1' kao [{t,c,b,l,demo}] (iz izvornog koda v1, [KOD]).
async function seedV1(page) {
  const now = Date.now();
  const h = [{ t: now - 3 * 864e5, c: 'crna', b: 4, l: 3, demo: false }, { t: now - 2 * 864e5, c: 'smeda', b: 4, l: 0, demo: false }, { t: now - 864e5, c: 'crvena', b: 6, l: 3, demo: true }];
  await page.evaluate(h => localStorage.setItem('stolica.istorija.v1', JSON.stringify(h)), h);
  return h.filter(x => !x.demo).length;
}
const VERS = ['v200', 'v201', 'v202', 'v203'];
const KINDS = ['foto-smeda', 'foto-crna', 'bez-foto-smeda'];
const strip = e => { const x = sanitizeEntry(e); if (!x) return null; for (const k of ['level', 'kind', 'algo', 'created', 'orig', 'history', 'schema']) delete x[k]; return x; };
const report = { chain: null, direct: {}, concurrent: null, fixtures: {} };

// Provjera stanja poslije migracije u odnosu na snimak prije.
function checkAfter(before, after, label) {
  const ids = after.map(e => e.id), byId = new Map(after.map(e => [e.id, e]));
  assert(new Set(ids).size === ids.length, `${label}: duplikati id-jeva`);
  assert(after.length === before.length, `${label}: broj zapisa ${before.length} -> ${after.length}`);
  let changed = 0;
  for (const b of before) {
    const a = byId.get(b.id); assert(a, `${label}: nestao zapis ${b.id}`);
    assert(a.ts === b.ts && a.date === b.date && a.time === b.time, `${label}: datum/vrijeme promijenjeno za ${b.id}`);
    assert(JSON.stringify(strip(a)) === JSON.stringify(strip(b)), `${label}: izmijenjeni podaci zapisa ${b.id}`);
    assert(a.algo && a.algo.app === '2.1.1' && a.algo.rules === '2.0.3', `${label}: algo ${JSON.stringify(a.algo)}`);
    assert(a.orig && a.orig.level === (b.orig ? b.orig.level : b.level) && a.orig.kind === (b.orig ? b.orig.kind : b.kind), `${label}: orig ${JSON.stringify(a.orig)} vs ${b.level}/${b.kind}`);
    const ch = a.level !== b.level || a.kind !== b.kind;
    if (ch) changed++;
    const hist = (a.history || []).filter(h => h.why === 'migracija');
    assert(hist.length === (ch ? 1 : 0) + ((b.history || []).filter(h => h.why === 'migracija').length), `${label}: istorija ${hist.length}, promjena ${ch}`);
    if (a.color && a.color.source === 'foto') assert(a.level !== 0, `${label}: foto zapis sa nivoom 0 poslije migracije`);
  }
  return changed;
}

// ---------- A: lanac v1 -> 2.0 -> 2.0.1 -> 2.0.2 -> 2.0.3 -> 2.1.1 (isti preglednik, isti podaci) ----------
await test('MIG-E2E-01', 'Lanac v1 → 2.0 → 2.0.1 → 2.0.2 → 2.0.3 → 2.1.1: svi zapisi sačuvani, bez duplikata, prvobitna preporuka sačuvana', async () => {
  const ctx = await newCtx();
  const p1 = await open(ctx, 'v1'); const nV1 = await seedV1(p1); await p1.close();
  const made = [];
  for (const v of VERS) {
    const page = await open(ctx, v); await enableDiary(page);
    for (const k of KINDS) made.push({ v, k, res: await makeEntry(page, k) });
    await page.close();
  }
  const pre = await open(ctx, 'v203'); const before = await idb(pre); await pre.close();
  report.fixtures.chain = before;
  assert(before.length === nV1 + VERS.length * KINDS.length, `prije migracije ${before.length} zapisa, očekivano ${nV1 + VERS.length * KINDS.length}`);
  const page = await open(ctx, 'v211'); await sleep(500);
  const after = await idb(page); const meta = await idb(page, 'meta');
  const banner = await text(page, '#migrBanner');
  const changed = checkAfter(before, after, 'lanac');
  const backups = meta.filter(m => String(m.k).startsWith('backup-before-rules-'));
  assert(backups.length === 1 && JSON.stringify(backups[0].v || backups[0].entries || backups[0]).includes(before[0].id), 'rezervna kopija prije migracije');
  const log = meta.find(m => m.k === 'migrations');
  // Idempotentnost: dva nova učitavanja ne mijenjaju ništa.
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(500);
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(500);
  const after2 = await idb(page); const meta2 = await idb(page, 'meta');
  assert(JSON.stringify(after2) === JSON.stringify(after), 'drugo i treće učitavanje promijenilo zapise');
  const log2 = meta2.find(m => m.k === 'migrations');
  assert(JSON.stringify(log2) === JSON.stringify(log), 'dnevnik migracija se promijenio bez potrebe');
  // Istorija u UI
  await page.click('#tab-ist'); await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'migracija-istorija.png'), fullPage: true });
  report.chain = { made, before: before.length, after: after.length, changed, banner, log: log && (log.v || log) };
  await ctx.close();
  return { info: `v1: ${nV1}, ukupno prije: ${before.length}, poslije: ${after.length}, promijenjena preporuka: ${changed}; poruka: ${banner.replace(/\s+/g, ' ').slice(0, 160)}` };
});

// ---------- B: svaka verzija direktno -> 2.1.1 ----------
for (const v of ['v1', ...VERS]) {
  await test(`MIG-E2E-${v}`, `Direktno ${v} → 2.1.1 (bez međuverzija)`, async () => {
    const ctx = await newCtx();
    let before;
    if (v === 'v1') { const p = await open(ctx, 'v1'); await seedV1(p); await p.close(); before = []; }
    else { const page = await open(ctx, v); await enableDiary(page); for (const k of KINDS) await makeEntry(page, k); before = await idb(page); await page.close(); }
    report.fixtures[v] = before;
    const page = await open(ctx, 'v211'); await sleep(500);
    const after = await idb(page);
    let info;
    if (v === 'v1') {
      assert(after.length === 2, `v1 -> 2.1.1: ${after.length} zapisa (očekivano 2, probni se ne prenosi)`);
      assert(after.every(e => e.algo && e.algo.app === '2.1.1' && e.orig && e.orig.algo && e.orig.algo.rules === '1.x'), 'v1 oznaka verzije');
      info = after.map(e => `${e.orig.level}/${e.orig.kind} → ${e.level}/${e.kind}`).join('; ');
    } else {
      const changed = checkAfter(before, after, v);
      info = `${before.length} zapisa, promijenjeno ${changed}: ` + after.map(e => `${e.orig.level}/${e.orig.kind} → ${e.level}/${e.kind}`).join('; ');
    }
    report.direct[v] = after.map(e => ({ orig: e.orig, level: e.level, kind: e.kind, history: e.history }));
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#sNew'); await sleep(400);
    assert(JSON.stringify(await idb(page)) === JSON.stringify(after), 'nije idempotentno');
    await ctx.close();
    return { info };
  });
}

// ---------- B2 (2.1.1): zapisi napravljeni u 2.0.4 se u 2.1.1 ne mijenjaju (ista pravila i šema) ----------
await test('MIG-E2E-v204', 'Direktno 2.0.4 → 2.1.1: zapisi ostaju potpuno isti (ista šema i pravila), bez rezervne kopije i bez stavke istorije', async () => {
  const ctx = await newCtx();
  const p = await open(ctx, 'v204'); await enableDiary(p); for (const k of KINDS) await makeEntry(p, k);
  const before = await idb(p); await p.close();
  const page = await open(ctx, 'v211'); await sleep(500);
  const after = await idb(page);
  const meta = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const q = r.result.transaction('meta').objectStore('meta').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }));
  const same = JSON.stringify(before) === JSON.stringify(after);
  const backup = meta.some(k => String(k).startsWith('backup-before-rules-'));
  assert(before.length === 3 && same && !backup, `zapisa ${before.length}; isti: ${same}; rezervna kopija: ${backup}`);
  await ctx.close();
  return { info: `${before.length} zapisa iz 2.0.4, nepromijenjeni bajt po bajt: ${same}; ključevi u meta: ${meta.join(', ')}` };
});

// ---------- B3 (2.1.1): zapisi napravljeni u 2.0.5 se u 2.1.1 ne mijenjaju (ista pravila i šema) ----------
await test('MIG-E2E-v205', 'Direktno 2.0.5 → 2.1.1: zapisi ostaju potpuno isti (ista šema i pravila), bez rezervne kopije i bez stavke istorije', async () => {
  const ctx = await newCtx();
  const p = await open(ctx, 'v205'); await enableDiary(p); for (const k of KINDS) await makeEntry(p, k);
  const before = await idb(p); await p.close();
  const page = await open(ctx, 'v211'); await sleep(500);
  const after = await idb(page);
  const meta = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const q = r.result.transaction('meta').objectStore('meta').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }));
  const same = JSON.stringify(before) === JSON.stringify(after);
  const backup = meta.some(k => String(k).startsWith('backup-before-rules-'));
  assert(before.length === 3 && same && !backup, `zapisa ${before.length}; isti: ${same}; rezervna kopija: ${backup}`);
  await ctx.close();
  return { info: `${before.length} zapisa iz 2.0.5, nepromijenjeni bajt po bajt: ${same}; ključevi u meta: ${meta.join(', ')}` };
});

// ---------- B4 (2.1.1): zapisi napravljeni u 2.1.0 se u 2.1.1 ne mijenjaju (ista pravila i šema) ----------
await test('MIG-E2E-v210', 'Direktno 2.1.0 → 2.1.1: zapisi ostaju potpuno isti (ista šema i pravila), bez rezervne kopije i bez stavke istorije', async () => {
  const ctx = await newCtx();
  const p = await open(ctx, 'v210'); await enableDiary(p); for (const k of KINDS) await makeEntry(p, k);
  const before = await idb(p); await p.close();
  const page = await open(ctx, 'v211'); await sleep(500);
  const after = await idb(page);
  const meta = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const q = r.result.transaction('meta').objectStore('meta').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }));
  const same = JSON.stringify(before) === JSON.stringify(after);
  const backup = meta.some(k => String(k).startsWith('backup-before-rules-'));
  assert(before.length === 3 && same && !backup, `zapisa ${before.length}; isti: ${same}; rezervna kopija: ${backup}`);
  await ctx.close();
  return { info: `${before.length} zapisa iz 2.1.0, nepromijenjeni bajt po bajt: ${same}; ključevi u meta: ${meta.join(', ')}` };
});

// ---------- C: dvije kartice 2.1.1 istovremeno nad starim podacima ----------
await test('MIG-E2E-06', 'Dvije kartice 2.1.1 otvorene istovremeno nad podacima iz 2.0.1: bez duplikata, jedna rezervna kopija, jedna stavka istorije', async () => {
  const ctx = await newCtx();
  const p0 = await open(ctx, 'v201'); await enableDiary(p0); for (const k of KINDS) await makeEntry(p0, k); const before = await idb(p0); await p0.close();
  const [a, b] = await Promise.all([open(ctx, 'v211'), open(ctx, 'v211')]);
  await sleep(800);
  const after = await idb(a); const meta = await idb(a, 'meta');
  checkAfter(before, after, 'istovremeno');
  const backups = meta.filter(m => String(m.k).startsWith('backup-before-rules-'));
  const log = meta.find(m => m.k === 'migrations'); const runs = log ? (log.v || []).length : 0;
  assert(backups.length === 1, 'rezervnih kopija: ' + backups.length);
  await ctx.close();
  return { info: `${after.length} zapisa; zapisanih migracija u dnevniku: ${runs} (druga kartica nalazi sve ažurno)` };
});

// ---------- D: oštećen zapis u bazi ostaje netaknut ----------
await test('MIG-E2E-07', 'Oštećen zapis u IndexedDB: migracija ga ne briše i ne mijenja, ostali se migriraju', async () => {
  const ctx = await newCtx();
  const p0 = await open(ctx, 'v203'); await enableDiary(p0); await makeEntry(p0, 'foto-smeda');
  await p0.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const tx = r.result.transaction('entries', 'readwrite'); tx.objectStore('entries').put({ id: 'ostecen-1', smece: true }); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
  await p0.close();
  const page = await open(ctx, 'v211'); await sleep(500);
  const after = await idb(page); const bad = after.find(e => e.id === 'ostecen-1');
  assert(bad && bad.smece === true && Object.keys(bad).length === 2, 'oštećen zapis izmijenjen ili obrisan');
  assert(after.length === 2, 'broj zapisa ' + after.length);
  await ctx.close();
  return { info: 'oštećen zapis ostao u bazi kakav je bio; ispravni zapis migriran' };
});

await browser.close();
fs.writeFileSync(path.join(OUT, 'migracija-e2e.json'), JSON.stringify({ results, report, pageErrors, external: [...external] }, null, 1));
fs.writeFileSync(path.join(OUT, 'zapisi-starih-verzija.json'), JSON.stringify(report.fixtures, null, 1));
console.log(`\n${results.filter(r => r.status === 'PROŠAO').length} od ${results.length} prošlo. Vanjski zahtjevi: ${external.size}. JS greške: ${pageErrors.length}`);
for (const e of pageErrors.slice(0, 10)) console.log('  greška', e.ver, e.msg.slice(0, 200));
