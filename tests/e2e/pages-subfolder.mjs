// 2.1.1: GitHub Pages u podfolderu repozitorija i javna demonstracija.
// Upotreba: node tests/e2e/pages-subfolder.mjs <izlazni_folder>
// Pravi demonstraciju alatom tools/build-demo.mjs, pa je služi kao https://<korisnik>.github.io/stool-color-check/
// (ovdje http://127.0.0.1:<port>/stool-color-check/). Punu aplikaciju služi u drugom podfolderu (/full/app/).
// Provjerava: nijedan zahtjev ne vraća 404 i nijedan ne ide van porijekla; demonstracija nema fotografije,
// simptome, procjenu, dnevnik ni IndexedDB; puna aplikacija u podfolderu registruje service worker sa ispravnim
// opsegom i učitava manifest prema jeziku. Oba jezika.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import http from 'node:http';
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const __pw = require('playwright-core');
const __E = process.env.PW_BROWSER || 'chromium';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const [OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const rec = (id, name, status, info) => { results.push({ id, name, status, info }); console.log(`${status.padEnd(7)} ${id} ${name} :: ${info}`); };

const DEMO = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-'));
execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-demo.mjs'), path.join(ROOT, 'app'), DEMO], { stdio: 'inherit' });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const MOUNTS = [['/stool-color-check/', DEMO], ['/full/app/', path.join(ROOT, 'app')]];
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const m = MOUNTS.find(([pre]) => p.startsWith(pre));
  if (!m) { res.writeHead(404); res.end(); return; }
  let f = path.normalize(path.join(m[1], p.slice(m[0].length)));
  if (!f.startsWith(m[1])) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${srv.address().port}`;
const launchOpt = __E === 'chromium' && !process.env.PW_BUNDLED ? { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] } : {};
const browser = await __pw[__E].launch(launchOpt);

async function page(locale, url, sw = 'block', mobile = false) {
  const ctx = await browser.newContext({ locale, serviceWorkers: sw, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: mobile && __E !== 'firefox', hasTouch: mobile });
  const p = await ctx.newPage(); const bad = [], ext = [], errs = [];
  p.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().replace(ORIGIN, '')}`); });
  p.on('request', r => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) ext.push(r.url()); });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(ORIGIN + url); await p.waitForSelector('#demoList button'); await sleep(500);
  return { ctx, p, bad, ext, errs };
}

for (const [loc, lang] of [['sr-RS', 'bs'], ['en-US', 'en']]) for (const mobile of [false, true]) {
  const tag = `${lang}-${mobile ? 'mobile' : 'desktop'}`;
  const { ctx, p, bad, ext, errs } = await page(loc, '/stool-color-check/', 'allow', mobile);
  const vis = async s => p.isVisible(s).catch(() => false);
  const hiddenOk = !(await vis('#tab-ist')) && !(await vis('#tab-stat')) && !(await vis('#tab-izv')) && !(await vis('#sNew')) && !(await vis('#sNoPhoto')) && !(await vis('label[for="sCam"]')) && !(await vis('label[for="sPick"]'));
  const banner = await vis('#pubDemoBanner');
  const noHealthUI = !(await vis('.sos')) && !(await vis('#countryAsk')) && !(await vis('#tab-info'));
  await p.click('#demoList button >> nth=4'); await sleep(1500); // smeđa sa crvenom mrljom (2 područja)
  const photoStepNoReplace = !(await vis('#fReplaceLbl'));
  await p.click('#next'); await sleep(800);
  const color = (await p.$eval('#colorOut', e => e.innerText)).replace(/\s+/g, ' ').slice(0, 120);
  const noHealthLabels = await p.$eval('#colorOut', el => !el.querySelector('.tagsus') && !/possible blood|moguće krvi|moguća krv/i.test(el.textContent));
  const neutralNote = await p.$eval('#colorOut', el => /measured colors of the synthetic sample|izmjerene boje sintetičkog uzorka/i.test(el.textContent));
  const steps = await p.$$eval('#steps li', l => l.length);
  const nextHidden = !(await vis('#next')), endNote = await vis('#pubDemoEnd');
  const noSym = !(await vis('#st-sym')) && !(await vis('#st-result'));
  // pokušaj da se fajl ipak učita (skriveni input): ne smije se otvoriti fotografija
  await p.setInputFiles('#sPick', path.join(ROOT, 'test-data', 'fixtures', 'smeda.png')).catch(() => {}); await sleep(800);
  const stillDemo = (await p.$$eval('#steps li', l => l.length)) === 2;
  const dbs = await p.evaluate(async () => indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : 'n/a');
  const swRegs = await p.evaluate(async () => navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0);
  const htmlLang = await p.evaluate(() => document.documentElement.lang);
  const man = await p.$eval('link[rel=manifest]', l => l.href.replace(location.origin, ''));
  await p.screenshot({ path: path.join(OUT, `demo-${tag}.png`), fullPage: false });
  const ok = !bad.length && !ext.length && !errs.length && hiddenOk && banner && noHealthUI && noHealthLabels && neutralNote && photoStepNoReplace && steps === 2 && nextHidden && endNote && noSym && stillDemo && Array.isArray(dbs) && dbs.length === 0 && swRegs === 0 && htmlLang === lang;
  rec(`PG-DEMO-${tag}`, 'Javna demonstracija u podfolderu /stool-color-check/: samo nacrtani uzorci i opis boje', ok ? 'PROŠAO' : 'PAO',
    `404: ${bad.length} ${bad.slice(0, 3).join('; ')}; vanjski: ${ext.length}; JS greške: ${errs.length} ${errs.slice(0, 2).join(' | ')}; sakriveno (dnevnik, foto, unos): ${hiddenOk}; natpis: ${banner}; bez zdravstvenih oznaka: ${noHealthLabels}; bez zdravstvenog UI: ${noHealthUI}; tehnički opis: ${neutralNote}; koraka: ${steps}; Dalje sakriveno na boji: ${nextHidden}; napomena o kraju: ${endNote}; simptomi/rezultat nedostupni: ${noSym}; učitavanje fajla odbijeno: ${stillDemo}; IndexedDB baze: ${JSON.stringify(dbs)}; SW: ${swRegs}; jezik: ${htmlLang}; manifest: ${man}; boja: "${color}"`);
  await ctx.close();
}

for (const [loc, lang, wantMan] of [['sr-RS', 'bs', 'manifest.webmanifest'], ['en-US', 'en', 'manifest.en.webmanifest']]) {
  const { ctx, p, bad, ext, errs } = await page(loc, '/full/app/', 'allow');
  await sleep(1500);
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? r.scope.replace(location.origin, '') : null; }).catch(() => null);
  const man = await p.$eval('link[rel=manifest]', l => l.getAttribute('href'));
  const manJson = await p.evaluate(async h => (await fetch(h)).json(), man);
  const icons = await p.evaluate(async m => { const out = []; for (const i of m.icons) out.push((await fetch(new URL(i.src, location.href))).status); return out; }, manJson);
  const ok = !bad.length && !ext.length && !errs.length && sw === '/full/app/' && man === wantMan && manJson.lang === lang && icons.every(s => s === 200);
  rec(`PG-FULL-${lang}`, 'Puna aplikacija u podfolderu /full/app/: putanje, service worker i manifest prema jeziku', ok ? 'PROŠAO' : 'PAO',
    `404: ${bad.length} ${bad.slice(0, 3).join('; ')}; vanjski: ${ext.length}; JS greške: ${errs.length}; SW opseg: ${sw}; manifest: ${man} (lang ${manJson.lang}, name "${manJson.name}"); ikone: ${icons.join(',')}`);
  await ctx.close();
}

await browser.close(); srv.close();
fs.writeFileSync(path.join(OUT, 'pages-subfolder.json'), JSON.stringify({ browser: __E, results }, null, 2));
const bad = results.filter(r => r.status !== 'PROŠAO').length;
console.log(`\n${results.length - bad} od ${results.length} PROŠAO.`);
process.exit(bad ? 1 : 0);
