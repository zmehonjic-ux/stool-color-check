import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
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
const [BASE, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const SMEDA = new URL('../../test-data/fixtures/smeda.png', import.meta.url).pathname;
const VPS = [[1366,900],[1366,768],[1280,720],[1920,1080],[1024,600],[768,1024],[390,844],[360,640],[320,568],[844,390]];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const res = [];
for (const [w,h] of VPS) {
  const mob = w < 900 && h > w || w <= 400;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob?2:1, serviceWorkers: 'block', locale: __L });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE); await p.waitForSelector('#sNew'); await p.waitForTimeout(300);
  await p.setInputFiles('#sPick', SMEDA);
  await p.waitForSelector('#phWork:not([hidden])'); await p.waitForFunction(() => document.getElementById('busy').hidden); await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const r = e => e.getBoundingClientRect();
    const sos = document.querySelector('.sos'), cv = document.getElementById('cv'), tn = document.querySelector('.tabnav');
    const tb0 = r(document.querySelector('#phWork .toolbar')).top, cv0 = r(cv);
    const atLoad = { tbTop: Math.round(tb0), cvBottom: Math.round(cv0.bottom) };
    cv.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const vh = innerHeight, sosH = r(sos).height, tnH = tn ? r(tn).height : 0;
    const c = r(cv);
    // occlusion probe: sample points across canvas, after scrollIntoView center
    cv.scrollIntoView({ block: 'center', behavior: 'instant' });
    const c2 = r(cv); let hid = 0, tot = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = c2.left + c2.width*i/10, y = c2.top + c2.height*j/10; tot++; if (y > vh || y < 0) { hid++; continue; } const el = document.elementFromPoint(x, y); if (el !== cv) hid++; }
    // bottom of page reachable
    scrollTo(0, 1e7); const last = document.querySelector('main').getBoundingClientRect().bottom;
    return { loadVisible: atLoad.tbTop >= tnH - 1 && atLoad.cvBottom <= vh - sosH + 1, vh, sosH: Math.round(sosH), tnH: Math.round(tnH), cvH: Math.round(c.height), avail: Math.round(vh - sosH - tnH), fits: c.height <= vh - sosH - tnH + 0.5, hiddenPct: Math.round(100*hid/tot), mainBottomGap: Math.round(vh - sosH - last) };
  });
  // full scan: every visible button/input on photo step, scrolled into view center: is it hit?
  const occl = await p.evaluate(() => { const bad = []; for (const el of document.querySelectorAll('main button, main input, main select, main a')) { if (!el.offsetParent || el.closest('details:not([open])') && !el.matches('summary')) continue; el.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = el.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width/2, b.top + b.height/2); if (t && t.closest('.sos')) bad.push(el.id || el.textContent.trim().slice(0,20)); } return bad; });
  await p.evaluate(() => document.getElementById('cv').scrollIntoView({ block: 'nearest' }));
  await p.screenshot({ path: path.join(OUT, `${w}x${h}.png`) });
  res.push({ vp: `${w}x${h}`, ...m, occluded: occl, errs: errs.length }); await ctx.close();
}
console.table(res); fs.writeFileSync(path.join(OUT, 'mjere.json'), JSON.stringify(res, null, 1)); await b.close();
