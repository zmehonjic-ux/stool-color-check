// 2.1.0, samo Node: svaki ključ koji kod ili index.html traži doslovno (t('kljuc'), data-i18n="kljuc",
// data-i18n-aria="kljuc") mora postojati u svim rječnicima. Dinamički ključevi (npr. 'cat_' + k) pokriveni su
// testom istih ključeva u js/tests-210.js, jer svaki rječnik mora imati sve ključeve iz 'bs'.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { LANGS, dict } from '../js/i18n.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export function i18nSourceTests() {
  const out = [];
  const check = (name, fn) => { const t0 = Date.now(); try { fn(); out.push({ kind: 'podaci', suite: 'Prevodi: izvorni kod (Node, 2.1.0)', name, pass: true, ms: Date.now() - t0 }); } catch (e) { out.push({ kind: 'podaci', suite: 'Prevodi: izvorni kod (Node, 2.1.0)', name, pass: false, err: e.message, ms: Date.now() - t0 }); } };
  const files = readdirSync(join(root, 'js')).filter(f => f.endsWith('.js') && !f.startsWith('tests') && !f.startsWith('i18n')).map(f => ['js/' + f, readFileSync(join(root, 'js', f), 'utf8')]);
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const used = new Map();
  for (const [f, src] of files) for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_-]+)'\s*[,)]/g)) used.set(m[1], f);
  for (const m of html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)) used.set(m[1], 'index.html');
  check(`Svi doslovni ključevi iz koda i index.html postoje u svim jezicima (${used.size} ključeva)`, () => {
    const bad = [];
    for (const { code } of LANGS) for (const [k, f] of used) if (!(k in dict(code))) bad.push(`${code}.${k} (${f})`);
    if (bad.length) throw new Error(bad.slice(0, 15).join(', '));
  });
  check('Kod ne sadrži direktno upisan bosanski tekst za korisnika (dijakritici van komentara i rječnika)', () => {
    const bad = [];
    for (const [f, src] of files) src.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      if (/^\s*\*/.test(line)) return;
      if (/['"`][^'"`]*[čćđšžČĆĐŠŽ][^'"`]*['"`]/.test(code)) bad.push(`${f}:${i + 1}`);
    });
    if (bad.length) throw new Error(bad.slice(0, 15).join(', '));
  });
  return out;
}
