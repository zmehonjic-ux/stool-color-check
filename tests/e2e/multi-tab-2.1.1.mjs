// 2.1.1: regresioni testovi za rad u više kartica i za izbor države.
// Upotreba: node multi-tab-2.1.1.mjs <url> <verzija> <izlazni_folder>
// Svi zapisi su sintetički. Scenariji:
//  M1 uvoz u tabu A ne smije prepisati zapis koji je u međuvremenu nastao ili izmijenjen u tabu B.
//  M2 "Obriši sve podatke" u tabu A dok je tab B otvoren: brisanje mora završiti, a tab B ne smije
//     dalje prikazivati obrisane podatke niti ih vratiti u bazu.
//  M3 jezik preglednika nije potvrda lokacije: država za broj hitne pomoći mora biti izričito potvrđena.
// Ishod: PROŠAO / PAO (za M1 i M2 i GUBITAK kad se podaci prepišu ili vrate).
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const __pw = require('playwright-core');
const __E = process.env.PW_BROWSER || 'chromium';
const [BASE, VER, OUT] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const rec = (id, name, status, info) => { results.push({ id, name, status, info }); console.log(`${status.padEnd(7)} ${id} ${name} :: ${info}`); };
const launchOpt = __E === 'chromium' && !process.env.PW_BUNDLED ? { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] } : {};
const browser = await __pw[__E].launch(launchOpt);
const ctxOpt = loc => ({ viewport: { width: 1280, height: 900 }, locale: loc, serviceWorkers: 'block', acceptDownloads: true });
const rawDB = page => page.evaluate(() => new Promise(res => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('entries')) { db.close(); res([]); return; } const tx = db.transaction(['entries']); const a = tx.objectStore('entries').getAll(); tx.oncomplete = () => { db.close(); res(a.result); }; }; r.onerror = () => res(null); r.onblocked = () => res('blocked'); setTimeout(() => res('timeout'), 4000); }));
const rawPut = (page, seed) => page.evaluate(async seed => { const d = await import('./js/data.js'); const e = d.sanitizeEntry({ schema: d.SCHEMA, ...seed, algo: d.currentAlgo(), created: d.currentAlgo() });
  await new Promise((res, rej) => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const tx = r.result.transaction('entries', 'readwrite'); tx.objectStore('entries').put(e); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; }); return e; }, seed);
const SEED = { id: 'vise-tabova-1', ts: Date.parse('2026-12-10T09:00:00'), date: '2026-12-10', time: '09:00', source: 'bez-fotografije', color: { source: 'nema', cats: [] }, bristol: 4, answers: { e_bleed: 'ne', e_vomit: 'ne', e_faint: 'ne', e_shock: 'ne', e_pain: 'ne' }, ext: { notes: 'sintetički zapis' }, level: 0, kind: 'bez_prijavljenih' };
async function open(ctx) { const p = await ctx.newPage(); await p.goto(BASE); await p.waitForSelector('#sNew'); await sleep(400); return p; }
async function diaryOn(p) { await p.click('#tab-pod'); if (!(await p.isChecked('#sDiary'))) await p.click('#sDiary'); await sleep(300); }
const confirmCountryIfAsked = async p => { if (await p.isVisible('#countryOk').catch(() => false)) { await p.click('#countryOk'); await sleep(200); } };

async function M1() {
  const ctx = await browser.newContext(ctxOpt('sr-RS'));
  const a = await open(ctx); await confirmCountryIfAsked(a); await diaryOn(a);
  // Fajl za uvoz: izvoz STARIJE verzije zapisa (napravljen funkcijom izvoza aplikacije).
  const fileJson = await a.evaluate(async seed => { const d = await import('./js/data.js'); return d.toJSON([d.sanitizeEntry({ schema: d.SCHEMA, ...seed, ext: { notes: 'starija verzija iz fajla' }, algo: d.currentAlgo(), created: d.currentAlgo() })]); }, SEED);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'uvoz-')), 'stara-kopija.json'); fs.writeFileSync(f, fileJson);
  // Tab B: zapis nastaje i mijenja se POSLIJE otvaranja taba A (A ga nema u memoriji).
  const b = await open(ctx);
  await rawPut(b, { ...SEED, ext: { notes: 'novija verzija iz taba B' }, bristol: 2 });
  await a.click('#tab-pod'); await sleep(300);
  await a.setInputFiles('#impFile', f); await sleep(1200);
  const msg = await a.$eval('#bakMsg', e => e.textContent).catch(async () => (await a.$eval('#live', e => e.textContent).catch(() => '')));
  const fin = (await rawDB(a)).find(e => e.id === SEED.id);
  const lost = !fin || fin.ext.notes !== 'novija verzija iz taba B' || fin.bristol !== 2;
  rec('M1', 'Uvoz u tabu A ne prepisuje zapis koji je u međuvremenu sačuvan u tabu B', lost ? 'GUBITAK' : 'PROŠAO',
    `u bazi poslije uvoza: napomena="${fin && fin.ext.notes}", bristol=${fin && fin.bristol}; poruka: "${(msg || '').slice(0, 160)}"`);
  await ctx.close();
}

async function M2() {
  const ctx = await browser.newContext(ctxOpt('sr-RS'));
  const a = await open(ctx); await confirmCountryIfAsked(a); await diaryOn(a);
  await rawPut(a, SEED); await a.reload(); await a.waitForSelector('#sNew'); await sleep(400);
  const b = await open(ctx); await b.click('#tab-ist'); await sleep(400);
  const bSeesBefore = await b.$(`#istList [data-edit="${SEED.id}"]`) != null;
  await a.click('#tab-pod'); await a.fill('#delWord', await a.evaluate(async () => (await import('./js/i18n.js')).t('del_word')));
  const t0 = Date.now();
  await a.click('#delForm button[type=submit]');
  let doneA = '';
  for (let i = 0; i < 30 && !doneA; i++) { await sleep(200); doneA = await a.$eval('#delMsg', e => e.textContent).catch(() => ''); }
  const ms = Date.now() - t0;
  await sleep(1500);
  // Tab B: šta prikazuje i da li vraća podatke kad korisnik nastavi raditi (promjena podešavanja, ponovni prikaz istorije).
  let bSeesAfter = null, bMsg = '';
  try { await b.waitForSelector('#tab-ist', { timeout: 8000 }); await sleep(1500); await b.click('#tab-ist'); await sleep(400); bSeesAfter = await b.$(`#istList [data-edit="${SEED.id}"]`) != null; bMsg = await b.$eval('#otherTabMsg', e => e.textContent).catch(() => ''); } catch (e) { bMsg = 'greška: ' + e.message; }
  try { await b.click('#tab-pod'); await b.selectOption('#sTheme', 'dark'); await sleep(500); } catch (e) { /* */ }
  const dbAfter = await rawDB(a);
  const dbs = await a.evaluate(async () => indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : null).catch(() => null);
  await a.screenshot({ path: path.join(OUT, `M2-${VER}-tab-A.png`) }); await b.screenshot({ path: path.join(OUT, `M2-${VER}-tab-B.png`) });
  const entriesLeft = Array.isArray(dbAfter) ? dbAfter.length : dbAfter;
  const ok = !!doneA && ms < 6000 && bSeesAfter === false && entriesLeft === 0;
  rec('M2', 'Brisanje svih podataka u tabu A dok je tab B otvoren', ok ? 'PROŠAO' : 'PAO',
    `tab B prije: vidi zapis=${bSeesBefore}; A poruka: "${doneA}" poslije ${ms} ms; tab B poslije: vidi obrisani zapis=${bSeesAfter}, poruka="${bMsg}"; zapisa u bazi: ${entriesLeft}; baze: ${JSON.stringify(dbs)}`);
  await ctx.close();
}

async function M3() {
  const ctx = await browser.newContext(ctxOpt('en-US'));
  const p = await open(ctx);
  const ask = await p.isVisible('#countryAsk').catch(() => false);
  const sos = await p.$eval('#sosN', e => e.textContent);
  const unconf = await p.$eval('.sos', e => e.innerText).catch(() => '');
  let after = '', persisted = false;
  if (ask) {
    await p.selectOption('#countryAskSel', { index: 0 }); await p.click('#countryOk'); await sleep(300);
    after = await p.$eval('#sosN', e => e.textContent);
    await p.reload(); await p.waitForSelector('#sNew'); await sleep(400);
    persisted = !(await p.isVisible('#countryAsk').catch(() => false)) && (await p.$eval('#sosN', e => e.textContent)) === after;
  }
  await p.screenshot({ path: path.join(OUT, `M3-${VER}.png`) });
  rec('M3', 'Jezik preglednika (en-US) nije potvrda države: traži se izričita potvrda prije nego broj važi kao potvrđen', ask && persisted ? 'PROŠAO' : 'PAO',
    `upit za državu prikazan: ${ask}; broj prije potvrde: ${sos}; traka: "${unconf.replace(/\s+/g, ' ').slice(0, 140)}"; poslije potvrde: ${after}; zapamćeno poslije ponovnog učitavanja: ${persisted}`);
  await ctx.close();
}

await M1(); await M2(); await M3();
await browser.close();
fs.writeFileSync(path.join(OUT, `vise-tabova-${VER}.json`), JSON.stringify({ version: VER, browser: __E, results }, null, 2));
const bad = results.filter(r => r.status !== 'PROŠAO').length;
console.log(`\n${VER}: ${results.length - bad} od ${results.length} PROŠAO.`);
