// 2.1.1, samo Node: provjere fajlova koje se ne mogu raditi u pregledniku (manifesti, oznaka varijante, putanje).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(APP, f), 'utf8');
function t(name, fn) { const s = Date.now(); try { fn(); return { kind: 'podaci', suite: 'Izdanje 2.1.1 (Node)', name, pass: true, ms: Date.now() - s }; } catch (e) { return { kind: 'podaci', suite: 'Izdanje 2.1.1 (Node)', name, pass: false, err: e.message, ms: Date.now() - s }; } }
const ok = (c, m) => { if (!c) throw new Error(m); };
export function releaseTests() {
  return [
    t('Manifesti bs i en: isti ključevi, ikone, start_url i scope; različit naziv i jezik', () => {
      const a = JSON.parse(rd('manifest.webmanifest')), b = JSON.parse(rd('manifest.en.webmanifest'));
      ok(JSON.stringify(Object.keys(a).sort()) === JSON.stringify(Object.keys(b).sort()), 'ključevi');
      for (const k of ['start_url', 'scope', 'id', 'icons', 'display', 'theme_color']) ok(JSON.stringify(a[k]) === JSON.stringify(b[k]), k);
      ok(a.lang === 'bs' && b.lang === 'en' && a.name !== b.name, 'jezik/naziv');
    }),
    t('Sve putanje u index.html, manifestima i sw.js su relativne (rade u podfolderu GitHub Pages)', () => {
      const bad = [];
      for (const m of rd('index.html').matchAll(/\b(?:src|href)="([^"]+)"/g)) if (/^\//.test(m[1])) bad.push(m[1]);
      for (const f of ['manifest.webmanifest', 'manifest.en.webmanifest']) for (const m of rd(f).matchAll(/"(?:src|start_url|scope|id)":\s*"([^"]+)"/g)) if (/^\//.test(m[1])) bad.push(f + ':' + m[1]);
      for (const m of rd('sw.js').matchAll(/'(\.?\/[^']*)'/g)) if (!m[1].startsWith('./')) bad.push('sw:' + m[1]);
      ok(!bad.length, bad.join(', '));
    }),
    t('sw.js kešira svaki JS modul i oba manifesta', () => {
      const sw = rd('sw.js'), missing = fs.readdirSync(path.join(APP, 'js')).filter(f => f.endsWith('.js') && !sw.includes(`'./js/${f}'`));
      ok(!missing.length && sw.includes('manifest.en.webmanifest'), missing.join(', '));
    }),
    t('index.html ima oznaku varijante "full"; javna demonstracija se pravi samo alatom build-demo', () => {
      ok(/<meta name="app-variant" content="full">/.test(rd('index.html')), 'nema oznake');
    })
  ];
}
