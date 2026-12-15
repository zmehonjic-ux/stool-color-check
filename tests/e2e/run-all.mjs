// Runs the Playwright end-to-end suites against a local static server.
// Usage: node tests/e2e/run-all.mjs [--browser chromium|firefox|webkit] [--suite name,...]
// Before the first run: npm install && npx playwright install <browser> && npm run fixtures
// Set PW_BUNDLED=1 to use Playwright's own Chromium instead of /usr/bin/google-chrome (CI does this).
// A suite fails when its output contains a failing line (PAO/FAIL/GUBITAK/GREŠKA) or it exits non-zero.
// INFO lines are informational results, not failures.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BROWSER = arg('--browser', process.env.PW_BROWSER || 'chromium');
const ONLY = arg('--suite', '');
const FIX = path.join(ROOT, 'test-data', 'generated');
const OUT = path.join(ROOT, 'test-results', BROWSER);
fs.mkdirSync(OUT, { recursive: true });
if (!fs.existsSync(path.join(FIX, 'fixtures.json'))) { console.error('Missing fixtures: run "npm run fixtures" first.'); process.exit(2); }

// Static server: /  -> app/, and /v1/ … /v210/ -> legacy builds, /v211/ -> app/ (for the migration test).
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
function serve(port) {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let base = path.join(ROOT, 'app');
    const m = p.match(/^\/(v\d+)(\/.*)?$/);
    if (m) { base = m[1] === 'v211' ? path.join(ROOT, 'app') : path.join(ROOT, 'test-data', 'legacy-builds', m[1]); p = m[2] || '/'; }
    let f = path.normalize(path.join(base, p));
    if (!f.startsWith(base)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}

const PORT = 8300 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}/`;
const node = process.execPath, E2E = path.join(ROOT, 'tests', 'e2e');
const SUITES = [
  { name: 'ui-en', browsers: ['chromium', 'firefox', 'webkit'], args: ['ui-en.mjs', BASE, path.join(OUT, 'ui-en'), FIX] },
  { name: 'two-tabs', browsers: ['chromium', 'firefox', 'webkit'], args: ['two-tabs.mjs', BASE, '2.1.1', path.join(OUT, 'two-tabs')] },
  { name: 'multi-tab-2.1.1', browsers: ['chromium', 'firefox', 'webkit'], args: ['multi-tab-2.1.1.mjs', BASE, '2.1.1', path.join(OUT, 'multi-tab')] },
  { name: 'pages-subfolder', browsers: ['chromium', 'firefox', 'webkit'], args: ['pages-subfolder.mjs', path.join(OUT, 'pages')] },
  { name: 'regression-2.0.5', browsers: ['chromium', 'firefox', 'webkit'], args: ['regression-2.0.5.mjs', BASE, '2.1.1', path.join(OUT, 'regression'), FIX, path.join(ROOT, 'app')] },
  { name: 'ui-tests', browsers: ['chromium'], args: ['ui-tests.mjs', BASE, '2.1.1', path.join(OUT, 'ui-tests'), FIX] },
  { name: 'ui-tests-2.0.4', browsers: ['chromium'], args: ['ui-tests-2.0.4.mjs', BASE, '2.1.1', path.join(OUT, 'ui-tests-2.0.4'), FIX] },
  { name: 'migration', browsers: ['chromium'], args: ['migration.mjs', `http://127.0.0.1:${PORT}`, path.join(OUT, 'migration'), FIX, path.join(ROOT, 'app', 'js', 'data.js')] },
  { name: 'layout', browsers: ['chromium'], args: ['layout.mjs', BASE, path.join(OUT, 'layout')] }
].filter(s => s.browsers.includes(BROWSER) && (!ONLY || ONLY.split(',').includes(s.name)));

const FAIL_LINE = /^(PAO|FAIL|GUBITAK|GREŠKA)\b/m;
const srv = await serve(PORT);
const summary = [];
for (const s of SUITES) {
  console.log(`\n=== ${s.name} (${BROWSER}) ===`);
  const out = await new Promise(res => {
    let buf = '';
    const p = spawn(node, s.args.map((a, i) => i === 0 ? path.join(E2E, a) : a), { env: { ...process.env, PW_BROWSER: BROWSER }, cwd: os.tmpdir() });
    p.stdout.on('data', d => { buf += d; process.stdout.write(d); });
    p.stderr.on('data', d => { buf += d; process.stderr.write(d); });
    p.on('close', code => res({ code, buf }));
  });
  const failed = out.code !== 0 || FAIL_LINE.test(out.buf);
  summary.push({ suite: s.name, browser: BROWSER, ok: !failed });
}
srv.close();
console.log('\nSummary:'); for (const r of summary) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.suite} (${r.browser})`);
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
process.exit(summary.every(r => r.ok) ? 0 : 1);
