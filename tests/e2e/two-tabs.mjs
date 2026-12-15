// 2.1.0: istovremeno čuvanje ISTOG zapisa iz dva taba (isti preglednik, ista IndexedDB baza).
// Upotreba: PW_NODE_MODULES=... node dva-taba.mjs <url> <verzija> <izlazni_folder>
// Scenariji (svi kroz korisnički interfejs, zapis je sintetički):
//  T1 izmjena–izmjena: oba taba otvore "Uredi" za isti zapis; A promijeni Bristol, B promijeni napomenu.
//  T2 brisanje–izmjena: A obriše zapis, B (dijalog otvoren ranije) sačuva izmjenu.
//  T3 ponovno čuvanje provjere–izmjena: A sačuva provjeru bez fotografije, B izmijeni napomenu u Istoriji,
//     A promijeni Bristol na rezultatu i ponovo sačuva.
// "Izgubljena izmjena" = vrijednost koju je jedan tab uspješno sačuvao nestane bez ikakve poruke.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
// PW_NODE_MODULES: folder sa node_modules koji sadrži playwright-core; bez njega se koristi paket iz repozitorija.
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
const rawDB = page => page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const db = r.result; const tx = db.transaction(['entries']); const a = tx.objectStore('entries').getAll(); tx.oncomplete = () => { db.close(); res(a.result); }; }; r.onerror = () => rej(r.error); }));
const SEED = { id: 'dva-taba-1', ts: Date.parse('2026-12-10T09:00:00'), date: '2026-12-10', time: '09:00', source: 'bez-fotografije', color: { source: 'nema', cats: [] }, bristol: 4, answers: { e_bleed: 'ne', e_vomit: 'ne', e_faint: 'ne', e_shock: 'ne', e_pain: 'ne' }, ext: { notes: 'sintetički zapis' }, level: 0, kind: 'bez_prijavljenih' };

async function setup(ctx) {
  const a = await ctx.newPage(); await a.goto(BASE); await a.waitForSelector('#sNew'); await sleep(400);
  await a.click('#tab-pod'); if (!(await a.isChecked('#sDiary'))) await a.click('#sDiary'); await sleep(300);
  // Sintetički zapis se upisuje kroz modul aplikacije (isti sanitizeEntry kao kod pravog čuvanja).
  await a.evaluate(async seed => { const d = await import('./js/data.js'); const e = d.sanitizeEntry({ schema: d.SCHEMA, ...seed, algo: d.currentAlgo(), created: d.currentAlgo() });
    await new Promise((res, rej) => { const r = indexedDB.open('provjera-stolice'); r.onsuccess = () => { const tx = r.result.transaction('entries', 'readwrite'); tx.objectStore('entries').put(e); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; }); }, SEED);
  await a.reload(); await a.waitForSelector('#sNew'); await sleep(400);
  const b = await ctx.newPage(); await b.goto(BASE); await b.waitForSelector('#sNew'); await sleep(400);
  return [a, b];
}
const openEdit = async p => { await p.click('#tab-ist'); await sleep(300); await p.click(`#istList [data-edit="${SEED.id}"]`); await sleep(300); };
const submitEdit = async p => { await p.click('#dlgForm button[type=submit], #dlgForm .pri'); await sleep(700); };
const live = p => p.$eval('#live', e => e.textContent).catch(() => '');
const dlgOpen = p => p.$eval('#dlg', d => d.open).catch(() => false);

async function T1() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'bs-BA', serviceWorkers: 'block' });
  const [a, b] = await setup(ctx);
  await openEdit(a); await openEdit(b);
  await a.selectOption('#eBristol', '2'); await submitEdit(a);
  const afterA = (await rawDB(a)).find(e => e.id === SEED.id);
  await b.fill('#e_notes', 'napomena iz taba B'); await submitEdit(b);
  const fin = (await rawDB(a)).find(e => e.id === SEED.id);
  const msgB = await live(b), openB = await dlgOpen(b);
  await b.screenshot({ path: path.join(OUT, `T1-${VER}-tab-B.png`) });
  const lost = afterA.bristol === 2 && fin.bristol !== 2;
  rec('T1', 'Izmjena–izmjena istog zapisa iz dva taba', lost ? 'GUBITAK' : 'BEZ GUBITKA',
    `poslije A: bristol=${afterA.bristol}; konačno: bristol=${fin.bristol}, napomena="${fin.ext.notes}"; tab B poruka: "${msgB}"; dijalog B otvoren: ${openB}; stavki istorije: ${(fin.history || []).length}`);
  await ctx.close();
}
async function T2() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'bs-BA', serviceWorkers: 'block' });
  const [a, b] = await setup(ctx);
  await openEdit(b);
  await a.click('#tab-ist'); await sleep(300);
  await a.click(`#istList [data-delete="${SEED.id}"]`); await sleep(150); await a.click(`#istList [data-delete="${SEED.id}"]`); await sleep(700);
  const afterA = (await rawDB(a)).filter(e => e.id === SEED.id).length;
  await b.fill('#e_notes', 'izmjena poslije brisanja'); await submitEdit(b);
  const fin = (await rawDB(a)).filter(e => e.id === SEED.id).length;
  const msgB = await live(b);
  const back = afterA === 0 && fin === 1;
  rec('T2', 'Brisanje u tabu A, pa čuvanje izmjene u tabu B', back ? 'GUBITAK' : 'BEZ GUBITKA',
    `poslije brisanja u A: ${afterA} zapisa; poslije čuvanja u B: ${fin} zapisa${back ? ' (obrisani zapis je vraćen bez upozorenja)' : ''}; tab B poruka: "${msgB}"`);
  await ctx.close();
}
async function T3() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'bs-BA', serviceWorkers: 'block' });
  const a = await ctx.newPage(); await a.goto(BASE); await a.waitForSelector('#sNew'); await sleep(400);
  await a.click('#tab-pod'); if (!(await a.isChecked('#sDiary'))) await a.click('#sDiary'); await sleep(300);
  await a.click('#tab-nova'); await a.click('#sNoPhoto'); await sleep(300);
  // bez fotografije: korak boja -> oblik -> simptomi -> rezultat
  for (let i = 0; i < 6 && !(await a.isVisible('#bris [data-b="4"]')); i++) { await a.click('#next'); await sleep(250); }
  await a.click('#bris [data-b="4"]'); await a.click('#next'); await sleep(250);
  await a.evaluate(() => { for (const i of document.querySelectorAll('#symOut input[type=radio]')) if (i.value === 'ne') i.click(); });
  await a.click('#next'); await sleep(300); await a.click('#saveBtn'); await sleep(700);
  const e1 = (await rawDB(a))[0];
  const b = await ctx.newPage(); await b.goto(BASE); await b.waitForSelector('#sNew'); await sleep(400);
  await b.click('#tab-ist'); await sleep(300); await b.click(`#istList [data-edit="${e1.id}"]`); await sleep(300);
  await b.fill('#e_notes', 'napomena iz taba B'); await submitEdit(b);
  const afterB = (await rawDB(a)).find(e => e.id === e1.id);
  await a.click('#steps [data-step="2"]'); await sleep(300); await a.click('#bris [data-b="5"]'); await sleep(200);
  await a.click('#steps [data-step="4"]'); await sleep(300);
  const dis = await a.$eval('#saveBtn', x => x.disabled);
  if (!dis) { await a.click('#saveBtn'); await sleep(700); }
  const fin = (await rawDB(a)).find(e => e.id === e1.id);
  const msgA = await a.$eval('#saveMsg', e => e.textContent).catch(() => '');
  await a.screenshot({ path: path.join(OUT, `T3-${VER}-tab-A.png`), fullPage: false });
  const lost = afterB.ext.notes === 'napomena iz taba B' && fin.ext.notes !== 'napomena iz taba B';
  rec('T3', 'Ponovno čuvanje provjere u tabu A poslije izmjene istog zapisa u tabu B', lost ? 'GUBITAK' : 'BEZ GUBITKA',
    `poslije B: napomena="${afterB.ext.notes}", bristol=${afterB.bristol}; konačno: napomena="${fin.ext.notes || ''}", bristol=${fin.bristol}; dugme onemogućeno: ${dis}; poruka u A: "${msgA}"`);
  await ctx.close();
}
for (const f of [T1, T2, T3]) { try { await f(); } catch (e) { rec(f.name, 'izuzetak', 'GREŠKA', String(e.message).split('\n')[0]); } }
await browser.close();
fs.writeFileSync(path.join(OUT, `dva-taba-${VER}.json`), JSON.stringify({ version: VER, browser: __E, results }, null, 2));
