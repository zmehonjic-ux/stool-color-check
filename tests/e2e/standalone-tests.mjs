// Poređenje standalone.html (file://) sa modularnom verzijom (http://localhost) na istim sintetičkim slikama.
// Upotreba: node standalone-tests.mjs <modular_url> <standalone_putanja> <fixtures> <izlaz>
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
// PW_NODE_MODULES: folder sa node_modules koji sadrži playwright-core; bez njega se koristi paket iz repozitorija.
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
const [MOD, SA, FIX, OUT] = process.argv.slice(2);
const fixtures = JSON.parse(fs.readFileSync(path.join(FIX, 'fixtures.json'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function run(url) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = [], ext = [], live = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('request', r => { const u = r.url(); if (!u.startsWith(url.split('?')[0].replace(/[^/]*$/, '')) && !/^(data|blob|about):/.test(u)) ext.push(u); });
  await p.goto(url); await p.waitForSelector('#sNew'); await sleep(300);
  const out = { errs, ext, checks: {} };
  for (const f of fixtures.filter(f => !/velika/.test(f.name))) {
    if (await p.$eval('#flow', e => !e.hidden)) await p.click('#restart');
    await p.setInputFiles('#sPick', path.join(FIX, f.name)); await p.waitForSelector('#phWork:not([hidden])'); await p.waitForFunction(() => document.getElementById('busy').hidden); await sleep(400);
    const { cw, ch, bb } = await p.evaluate(() => { const c = document.getElementById('cv'); return { cw: c.clientWidth, ch: c.clientHeight, bb: c.getBoundingClientRect().toJSON() }; });
    const s = Math.min(cw / f.w, ch / f.h), ox = -(cw / s - f.w) / 2, oy = -(ch / s - f.h) / 2;
    for (const pt of [f.stool, f.patch]) await p.mouse.click(bb.left + (pt.x - ox) * s, bb.top + (pt.y - oy) * s);
    await p.click('#mRef'); await p.mouse.click(bb.left + (f.white.x - ox) * s, bb.top + (f.white.y - oy) * s); await p.click('#mMark');
    await sleep(600); await p.waitForFunction(() => document.getElementById('busy').hidden);
    await p.click('#next'); await sleep(400);
    out.checks[f.name] = await p.evaluate(() => [...document.querySelectorAll('#colorOut .rcard')].map(c => c.innerText.replace(/\s+/g, ' ').trim()));
  }
  out.liveWorkerErr = await p.evaluate(() => document.getElementById('live').innerText);
  // razvojni testovi u aplikaciji
  await p.click('#tab-pod'); await p.click('#sDev'); await sleep(200); await p.click('#tab-dev'); await p.click('#devRun');
  await p.waitForFunction(() => /\d+\s*\/\s*\d+|od \d+/.test(document.getElementById('devOut').innerText), null, { timeout: 120000 }).catch(() => {});
  await sleep(500);
  out.dev = (await p.$eval('#devOut', e => e.innerText)).split('\n').filter(l => /od|prošl|PAO|/i.test(l)).slice(0, 3).join(' | ');
  // šifrovanje dostupno?
  out.crypto = await p.evaluate(() => !!(window.crypto && crypto.subtle) && window.isSecureContext);
  out.idb = await p.evaluate(async () => { try { const l = await indexedDB.databases(); return l.map(d => d.name).join(','); } catch (e) { return 'greška: ' + e.message; } });
  out.pwa = await p.$eval('#pwaInfo', e => e.innerText);
  await p.screenshot({ path: path.join(OUT, (url.startsWith('file') ? 'standalone' : 'modular') + '-dev-testovi.png'), fullPage: false });
  await ctx.close(); return out;
}
const m = await run(MOD), s = await run('file://' + path.resolve(SA));
const diffs = Object.keys(m.checks).filter(k => JSON.stringify(m.checks[k]) !== JSON.stringify(s.checks[k]));
const res = { modular: m, standalone: s, razlike_u_analizi: diffs };
fs.writeFileSync(path.join(OUT, 'standalone-poredjenje.json'), JSON.stringify(res, null, 1));
console.log('fajlova upoređeno:', Object.keys(m.checks).length, 'razlika:', diffs.length, diffs);
console.log('dev modular:', m.dev, '\ndev standalone:', s.dev);
console.log('crypto', m.crypto, s.crypto, 'idb', m.idb, '|', s.idb, '\npwa', m.pwa, '|', s.pwa, '\nerr', m.errs, s.errs, '\next', m.ext, s.ext, '\nlive', s.liveWorkerErr);
await b.close();
