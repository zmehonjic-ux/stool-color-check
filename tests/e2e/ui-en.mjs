// 2.1.0: engleski interfejs na desktopu i mobilnom (Playwright). Sintetičke slike, bez stvarnih fotografija.
// Upotreba: PW_NODE_MODULES=... node ui-en.mjs <url> <izlazni_folder> <fixture_folder>
// PW_BROWSER = chromium | firefox | webkit (podrazumijevano chromium).
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
// PW_NODE_MODULES: folder sa node_modules koji sadrži playwright-core; bez njega se koristi paket iz repozitorija.
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const __pw = require('playwright-core');
const ENG = process.env.PW_BROWSER || 'chromium';
const [BASE, OUT, FIX] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const fixtures = JSON.parse(fs.readFileSync(path.join(FIX, 'fixtures.json'), 'utf8'));
const fx = n => fixtures.find(f => f.name === n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [], errors = [];
const rec = (id, name, pass, info = '') => { results.push({ id, name, status: pass ? 'PASS' : 'FAIL', info }); console.log(`${(pass ? 'PASS' : 'FAIL').padEnd(5)} ${id} ${name}${info ? ' :: ' + info : ''}`); };
async function test(id, name, fn) { try { const r = await fn(); rec(id, name, r.pass, r.info); } catch (e) { rec(id, name, false, 'exception: ' + String(e.message || e).split('\n')[0]); } }
// Bosanski ostaci: dijakritici ili česte bosanske riječi. Izuzeci: naziv jezika u izboru jezika.
const BCS = /[čćđšžČĆĐŠŽ]|\b(stolic\w*|ljekar\w*|područj\w*|zapis\w*|boja|fotografij\w*|provjer\w*|podešavanj\w*|dnevnik\w*|nije|preporuk\w*)\b/i;
const launchOpt = ENG === 'chromium' && !process.env.PW_BUNDLED ? { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] } : {};
const browser = await __pw[ENG].launch(launchOpt);
const KINDS = {
  desktop: { viewport: { width: 1366, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...(ENG === 'firefox' ? {} : { isMobile: true }) }
};
const visibleText = page => page.evaluate(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, el = n.parentElement; if (!el || !n.textContent.trim()) continue;
    if (el.closest('#sLang, script, style, [hidden]')) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    out.push(n.textContent.trim());
  }
  return out;
});
const attrTexts = page => page.evaluate(() => [...document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')].filter(el => !el.closest('#sLang')).flatMap(el => ['aria-label', 'title', 'placeholder', 'alt'].map(a => el.getAttribute(a)).filter(Boolean)));
const leftovers = arr => [...new Set(arr.filter(s => BCS.test(s)))];
const SPREAD = f => [[379, 372], [432, 331], [586, 352]].map(([x, y]) => ({ x: Math.round(x * f.w / 960), y: Math.round(y * f.h / 680) }));
async function clickImage(page, iw, ih, ix, iy) {
  await page.$eval('#cv', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const { cw, ch, b } = await page.evaluate(() => { const cv = document.getElementById('cv'); return { cw: cv.clientWidth, ch: cv.clientHeight, b: cv.getBoundingClientRect().toJSON() }; });
  const s = Math.min(cw / iw, ch / ih), ox = -(cw / s - iw) / 2, oy = -(ch / s - ih) / 2;
  await page.mouse.click(b.left + (ix - ox) * s, b.top + (iy - oy) * s);
}
const waitIdle = async page => { await sleep(400); await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 30000 }); await sleep(250); };
const shot = (page, kind, name) => page.screenshot({ path: path.join(OUT, `${kind}-${name}.png`), fullPage: false });
const tab = async (page, kind, n) => {
  if (kind === 'mobile') await page.$eval('#tab-' + n, e => e.scrollIntoView({ block: 'nearest', inline: 'center' }));
  await page.click('#tab-' + n); await sleep(350);
};

// Use a deterministic test double rather than assigning methods on native WebIDL
// objects (which may reject or ignore assignments). Test both capability paths on every engine.
async function withSpeechDouble(page, fn) {
  const native = await page.evaluate(() => {
    const names = ['speechSynthesis', 'SpeechSynthesisUtterance'];
    const descriptors = names.map(n => Object.getOwnPropertyDescriptor(window, n));
    const original = { api: typeof window.speechSynthesis?.speak === 'function',
      utterance: typeof window.SpeechSynthesisUtterance === 'function',
      ownConfigurable: descriptors.map(d => d ? d.configurable : null) };
    const state = { mode: 'no-voice', said: [], last: null, cancels: 0 };
    const Utterance = class { constructor(text) { this.text = text; } };
    const synth = {
      getVoices: () => state.mode === 'voice' ? [{ lang: 'en-GB' }] : [],
      cancel: () => { state.cancels++; },
      speak: u => {
        if (state.mode === 'throw') throw new Error('Simulated speech backend failure');
        state.last = u;
        state.said.push({ text: u.text, lang: u.lang, voice: u.voice?.lang || null });
      }
    };
    state.restore = () => names.forEach((n, i) => {
      if (descriptors[i]) Object.defineProperty(window, n, descriptors[i]);
      else delete window[n];
    });
    try {
      Object.defineProperty(window, names[0], { configurable: true, get: () => state.mode === 'absent' ? undefined : synth });
      Object.defineProperty(window, names[1], { configurable: true, get: () => state.mode === 'absent' ? undefined : Utterance });
      if (window.speechSynthesis !== synth || window.SpeechSynthesisUtterance !== Utterance) throw new Error('Speech test double was not installed');
      window.__speechTest = state;
    } catch (e) { state.restore(); throw e; }
    return original;
  });
  try { return await fn(native); }
  finally { await page.evaluate(() => { window.__speechTest.restore(); delete window.__speechTest; }); }
}
const speechButton = page => page.$eval('#speak', e => ({ text: e.textContent.trim(), on: !!e.dataset.on }));
const speechMessage = page => page.$eval('#saveMsg', e => e.textContent);
const speechState = page => page.evaluate(() => ({ said: window.__speechTest.said, cancels: window.__speechTest.cancels }));
const speechMode = (page, mode) => page.evaluate(m => { window.__speechTest.mode = m; }, mode);
const liveIs = (page, message) => page.waitForFunction(m => document.getElementById('live').textContent === m, message, { timeout: 5000 });
const isRead = b => b.text === 'Read aloud' && !b.on;
const isStop = b => b.text === 'Stop reading' && b.on;

// The start screen exists before boot has read IndexedDB and applied settings.
// storageInfo is populated by applySettings, including on a fresh profile.
const settingsReady = page => page.waitForFunction(
  () => !!document.getElementById('storageInfo')?.textContent.trim(), null, { timeout: 15000 });
const languageApplied = (page, lang) => page.waitForFunction(
  expected => document.documentElement.lang === expected, lang, { timeout: 15000 });

for (const [kind, opt] of Object.entries(KINDS)) {
  const ctx = await browser.newContext({ ...opt, locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(kind + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(kind + ' console: ' + m.text()); });
  await page.goto(BASE); await settingsReady(page); await page.waitForSelector('#sNew');
  const K = kind.toUpperCase();

  await test(`EN-${K}-01`, 'Default language from an English browser is English (html lang, title, start screen)', async () => {
    const lang = await page.evaluate(() => document.documentElement.lang), title = await page.title();
    const h = await page.$eval('#start h2, #start h1', e => e.innerText).catch(() => '');
    await shot(page, kind, '01-start');
    return { pass: lang === 'en' && title === 'Stool Color Check' && /described in words/.test(h), info: `lang=${lang}; title="${title}"; heading="${h}"` };
  });
  await test(`EN-${K}-02`, 'Start screen and emergency bar: no Bosnian text in visible text or ARIA/title attributes', async () => {
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    return { pass: !l.length, info: l.length ? l.slice(0, 6).join(' | ') : 'none' };
  });

  await test(`EN-${K}-03`, 'Photo check in English: result, color description, numbers with decimal point', async () => {
    await page.click('#tab-pod'); if (!(await page.isChecked('#sDiary'))) await page.click('#sDiary'); await page.waitForSelector('#sDiary:checked');
    await tab(page, kind, 'nova');
    const f = fx('smeda.png');
    await page.setInputFiles('#sPick', path.join(FIX, f.name));
    await page.waitForSelector('#phWork:not([hidden])', { timeout: 30000 }); await waitIdle(page);
    for (const p of SPREAD(f)) await clickImage(page, f.w, f.h, p.x, p.y);
    await waitIdle(page);
    await shot(page, kind, '02-photo');
    const geo = await page.$eval('#geoOut', e => e.innerText).catch(() => '');
    await page.click('#next'); await waitIdle(page);
    for (const b of await page.$$('#colorOut [data-stool="da"], #colorOut button[data-v="da"]')) { try { await b.click(); } catch (e) { /* */ } }
    await shot(page, kind, '03-color');
    const col = await page.$eval('#colorOut', e => e.innerText);
    await page.click('#next'); await sleep(300); await page.click('#bris [data-b="4"]'); await shot(page, kind, '04-shape'); await page.click('#next'); await sleep(300);
    await page.evaluate(() => { for (const i of document.querySelectorAll('#symOut input[type=radio]')) if (i.value === 'ne') i.click(); });
    await shot(page, kind, '05-symptoms');
    await page.click('#next'); await sleep(500);
    await shot(page, kind, '06-result');
    const res = await page.$eval('#resOut', e => e.innerText);
    const decOk = /\d\.\d/.test(geo + col) && !/\d,\d(?!\d{2})/.test(geo.replace(/\d{1,3}(,\d{3})+/g, ''));
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    return { pass: /NO CONCLUSION/.test(res) && /Brown/.test(col) && decOk && !l.length, info: `result: ${res.split('\n').slice(0, 2).join(' / ')}; geometry sample: "${geo.split('\n').find(s => /%/.test(s)) || ''}"; BCS leftovers: ${l.slice(0, 4).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-04`, 'Read aloud: no matching voice, selected voice, and unsupported browser (deterministic API double)', async () => withSpeechDouble(page, async native => {
    await page.click('#speak');
    const msg = await speechMessage(page), first = (await speechState(page)).said[0], playing = await speechButton(page);
    const beforeCancel = (await speechState(page)).cancels;
    await page.click('#speak');
    const cancelled = (await speechState(page)).cancels > beforeCancel && isRead(await speechButton(page));
    const noVoice = !!first && /^en/.test(first.lang) && first.text.trim().length > 0 && /English voice/.test(msg) && !BCS.test(first.text) && isStop(playing) && cancelled;
    await speechMode(page, 'voice'); await page.click('#speak');
    const second = (await speechState(page)).said[1];
    const selected = !!second && second.lang === 'en-GB' && second.voice === 'en-GB' && isStop(await speechButton(page));
    await page.click('#speak');
    await speechMode(page, 'absent');
    const expected = 'This browser does not support reading aloud.';
    const unavailable = await page.evaluate(() => window.speechSynthesis === undefined && window.SpeechSynthesisUtterance === undefined);
    const count = (await speechState(page)).said.length;
    let fallback = unavailable;
    for (let i = 0; i < 2; i++) {
      await page.click('#speak'); await liveIs(page, expected);
      fallback = fallback && (await speechMessage(page)) === expected && isRead(await speechButton(page)) && (await speechState(page)).said.length === count;
    }
    return { pass: noVoice && selected && fallback, info: `native API=${JSON.stringify(native)}; no-voice=${noVoice}; selected voice=${selected}; unsupported fallback=${fallback} (simulated, no audio playback)` };
  }));
  await test(`EN-${K}-04B`, 'Read aloud: completion, backend errors, and stale events (deterministic API double)', async () => withSpeechDouble(page, async () => {
    const expected = 'Reading aloud is currently unavailable.';
    await speechMode(page, 'throw'); await page.click('#speak'); await liveIs(page, expected);
    const thrown = (await speechMessage(page)) === expected && isRead(await speechButton(page)) && (await speechState(page)).said.length === 0;
    await speechMode(page, 'no-voice'); await page.click('#speak');
    const started = isStop(await speechButton(page));
    await page.evaluate(() => window.__speechTest.last.onend());
    const ended = isRead(await speechButton(page));
    await page.click('#speak');
    await page.evaluate(() => { window.__speechTest.stale = window.__speechTest.last; });
    await page.click('#speak'); await page.click('#speak');
    await page.evaluate(() => window.__speechTest.stale.onerror({ error: 'canceled' }));
    const staleIgnored = isStop(await speechButton(page));
    await page.evaluate(() => window.__speechTest.last.onerror({ error: 'audio-hardware' }));
    await liveIs(page, expected);
    const asyncFailure = isRead(await speechButton(page)) && (await speechMessage(page)) === expected;
    return { pass: thrown && started && ended && staleIgnored && asyncFailure, info: `throw=${thrown}; started=${started}; completion=${ended}; stale ignored=${staleIgnored}; async error=${asyncFailure} (simulated, no audio playback)` };
  }));
  await test(`EN-${K}-05`, 'Save to diary; History table and calendar in English with English dates', async () => {
    await page.click('#saveBtn');
    await page.waitForFunction(() => document.getElementById('saveBtn')?.textContent.trim() === 'Saved to diary', null, { timeout: 15000 });
    await tab(page, kind, 'ist');
    await shot(page, kind, '07-history');
    const txt = await page.$eval('#istOut', e => e.innerText);
    const dOk = /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\b/.test(txt);
    await page.click('#istView [data-v="cal"]').catch(() => {}); await sleep(300);
    await shot(page, kind, '08-calendar');
    const cal = await page.$eval('#istOut', e => e.innerText);
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    await page.click('#istView [data-v="table"]').catch(() => {}); await sleep(200);
    return { pass: dOk && /(January|February|March|April|May|June|July|August|September|October|November|December)/.test(cal) && !l.length, info: `date found: ${dOk}; BCS leftovers: ${l.slice(0, 4).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-06`, 'Edit dialog in English (labels, ARIA, Save/Cancel)', async () => {
    await page.click('#istOut [data-edit]'); await sleep(300);
    await shot(page, kind, '09-edit-dialog');
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    const t = await page.$eval('#dlg', e => e.innerText);
    await page.click('#dlgCancel'); await sleep(200);
    return { pass: /Edit entry/.test(t) && /Save/.test(t) && /Cancel/.test(t) && !l.length, info: `BCS leftovers: ${l.slice(0, 4).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-07`, 'Statistics in English', async () => {
    await tab(page, kind, 'stat'); await shot(page, kind, '10-statistics');
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    const t = await page.$eval('#statOut', e => e.innerText);
    return { pass: /Entries in period/.test(t) && !l.length, info: `BCS leftovers: ${l.slice(0, 4).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-08`, 'Report preview, CSV and PDF downloads in English (CSV comma separator, decimal point)', async () => {
    await tab(page, kind, 'izv'); await sleep(400);
    await shot(page, kind, '11-report');
    const rep = await page.$eval('#repOut', e => e.innerText);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('#bCsv')]);
    const csvPath = path.join(OUT, `${kind}-${dl.suggestedFilename()}`); await dl.saveAs(csvPath);
    const csv = fs.readFileSync(csvPath, 'utf8');
    const [dp] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#bPdf')]);
    const pdfPath = path.join(OUT, `${kind}-${dp.suggestedFilename()}`); await dp.saveAs(pdfPath);
    const pdfRaw = fs.readFileSync(pdfPath).toString('latin1');
    // Nevidljivi tekstualni sloj je zapisan heksadecimalno (<...> Tj); dekodira se radi provjere jezika.
    const pdf = pdfRaw + '\n' + [...pdfRaw.matchAll(/<([0-9a-fA-F]+)> Tj/g)].map(m => Buffer.from(m[1], 'hex').toString('latin1')).join('\n');
    const meta = (pdfRaw.match(/\/Title \(([^)]*)\) \/Producer \(([^)]*)\)/) || []).slice(1).join(' | ');
    const l = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    const head = csv.split(/\r\n/)[0];
    const pass = /Symptom diary report/.test(rep) && !BCS.test(rep) && head.startsWith('﻿Date,Time,Color,') && /stool-diary-/.test(dl.suggestedFilename()) && /stool-report-/.test(dp.suggestedFilename()) && pdf.startsWith('%PDF') && /Symptom diary report/.test(pdf) && !BCS.test(pdf.split('\n').filter(x => !/^[\x00-\x1f]/.test(x)).join(' ').replace(/[^\x20-\x7e]/g, ' ')) && /Stool Color Check/.test(meta) && !l.length;
    return { pass, info: `CSV header: "${head.slice(1, 70)}…"; CSV row: "${(csv.split(/\r\n/)[1] || '').slice(0, 90)}"; PDF ${fs.statSync(pdfPath).size} B, text layer English: ${/Symptom diary report/.test(pdf)}; metadata: ${meta}; BCS leftovers: ${l.slice(0, 4).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-09`, 'Settings and Information tabs in English', async () => {
    await tab(page, kind, 'pod'); await shot(page, kind, '12-settings');
    const l1 = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    await tab(page, kind, 'info'); await shot(page, kind, '13-info');
    const l2 = leftovers([...(await visibleText(page)), ...(await attrTexts(page))]);
    return { pass: !l1.length && !l2.length, info: `settings: ${l1.slice(0, 3).join(' | ') || 'none'}; info: ${l2.slice(0, 3).join(' | ') || 'none'}` };
  });
  await test(`EN-${K}-10`, 'Development mode tests run and are labelled in English (test names stay developer identifiers)', async () => {
    await tab(page, kind, 'pod'); if (!(await page.isChecked('#sDev'))) await page.click('#sDev'); await sleep(200);
    await tab(page, kind, 'dev'); await page.click('#devRun');
    await page.waitForFunction(() => /Tests passed/.test(document.getElementById('devOut').innerText), null, { timeout: 180000 });
    const t = await page.$eval('#devOut', e => e.innerText);
    const m = t.match(/Tests passed: (\d+) of (\d+)/);
    await shot(page, kind, '14-dev-tests');
    const lab = await page.$eval('#devOut td[data-l]', e => e.getAttribute('data-l')).catch(() => '');
    return { pass: !!m && m[1] === m[2] && /passed/.test(t) && lab === 'Test', info: (m ? m[0] : t.slice(0, 80)) + `; cell label: ${lab}` };
  });
  await test(`EN-${K}-11`, 'Switching language English → Bosnian → English works live and is remembered after reload', async () => {
    await tab(page, kind, 'pod');
    await page.selectOption('#sLang', 'bs'); await languageApplied(page, 'bs');
    const bsLang = await page.evaluate(() => document.documentElement.lang), bsTab = await page.$eval('#tab-pod', e => e.innerText);
    await page.reload(); await settingsReady(page); await page.waitForSelector('#sNew');
    const keep = await page.evaluate(() => document.documentElement.lang);
    await tab(page, kind, 'pod'); await page.selectOption('#sLang', 'en'); await languageApplied(page, 'en');
    const enTab = await page.$eval('#tab-pod', e => e.innerText), enLang = await page.evaluate(() => document.documentElement.lang);
    return { pass: bsLang === 'bs' && /Podešavanja/.test(bsTab) && keep === 'bs' && enLang === 'en' && /Settings/.test(enTab), info: `after bs: lang=${bsLang}, tab="${bsTab}"; after reload: ${keep}; after en: lang=${enLang}, tab="${enTab}"` };
  });
  await ctx.close();
}
await browser.close();
console.log(`\n${results.filter(r => r.status === 'PASS').length} of ${results.length} PASS. JS errors: ${errors.length}`, errors.slice(0, 5));
fs.writeFileSync(path.join(OUT, `ui-en-${ENG}.json`), JSON.stringify({ browser: ENG, results, errors }, null, 2));
