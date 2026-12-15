// 2.1.1: pravi JAVNU DEMONSTRACIJU za GitHub Pages iz foldera app/.
// Upotreba: node tools/build-demo.mjs <app_folder> <izlazni_folder>
// Demonstracija je ista aplikacija sa oznakom <meta name="app-variant" content="public-demo">. U tom režimu
// aplikacija prikazuje samo nacrtane (sintetičke) uzorke i opis boje: nema učitavanja fotografija, unosa
// simptoma, zdravstvene procjene, dnevnika, izvještaja, uvoza ni IndexedDB baze, i ne registruje service worker.
// Algoritmi i pravila se ne mijenjaju; kopiraju se samo fajlovi potrebni za rad (bez testova).
import fs from 'node:fs'; import path from 'node:path';
const [APP, OUT] = process.argv.slice(2);
if (!APP || !OUT) { console.error('usage: node tools/build-demo.mjs <app> <out>'); process.exit(2); }
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const SKIP_JS = /^tests(-\d+)?\.js$/; // testovi iz razvojnog režima nisu dio demonstracije
for (const d of ['css', 'icons', 'js']) {
  fs.mkdirSync(path.join(OUT, d), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, d))) {
    const src = path.join(APP, d, f);
    if (!fs.statSync(src).isFile() || (d === 'js' && SKIP_JS.test(f))) continue;
    fs.copyFileSync(src, path.join(OUT, d, f));
  }
}
for (const f of ['manifest.webmanifest', 'manifest.en.webmanifest']) fs.copyFileSync(path.join(APP, f), path.join(OUT, f));
let html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const before = html;
html = html.replace('<meta name="app-variant" content="full">', '<meta name="app-variant" content="public-demo">\n<meta name="robots" content="noindex">');
if (html === before) throw new Error('index.html nema oznaku <meta name="app-variant" content="full">');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
// Provjera: demonstracija ne smije sadržavati reference na fajlove kojih nema.
const missing = [...html.matchAll(/\b(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).filter(p => !fs.existsSync(path.join(OUT, p)));
if (missing.length) throw new Error('nedostaju fajlovi: ' + missing.join(', '));
console.log('public demo:', OUT, fs.readdirSync(path.join(OUT, 'js')).length, 'JS files');
