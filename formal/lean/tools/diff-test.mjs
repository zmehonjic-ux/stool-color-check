// Diferencijalni test: poredi Lean model (Pravila.lean) sa decide() iz app/js/rules.js
// na nasumičnim ulazima. Upotreba (iz formal/lean):  node tools/diff-test.mjs [broj]
import { decide } from '../../../app/js/rules.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const N = Number(process.argv[2] || 100000);
let seed = 20261219;
// xorshift32 uses exact 32-bit operations.
const rnd = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};
const pick = a => a[Math.floor(rnd() * a.length)];
const Q = ['e_bleed','e_vomit','e_faint','e_shock','e_pain','c_tar','c_iron','c_bism','c_darkfood',
  'c_redfood','c_thin','c_jaund','c_barium','c_fat','s_fever','s_dehyd'];
const CATS = ['crna','tamnocrvena','crvena','crvenkasta','blijeda','neodredjena','zuta','zelena','plava','smeda'];

function gen() {
  const answers = {};
  const pEm = rnd() < 0.6 ? 0 : 0.3;           // često bez hitnih "da", da se testira ostatak
  for (const q of Q) {
    const r = rnd();
    if (q.startsWith('e_')) answers[q] = r < pEm ? 'da' : r < 0.9 ? 'ne' : r < 0.95 ? 'nesig' : undefined;
    else answers[q] = r < 0.3 ? 'da' : r < 0.6 ? 'ne' : r < 0.75 ? 'nesig' : undefined;
    if (answers[q] === undefined) delete answers[q];
  }
  const source = pick(['foto','foto','opis','nema']);
  const cats = CATS.filter(() => rnd() < 0.15);
  const color = { source, cats };
  if (source === 'foto') {
    color.grade = pick(['dobar','ogranicen','nedovoljan']);
    color.coverage = pick(['nema','djelimicna','dovoljna']);
    color.marked = pick([0, 0, 1, 2]);
  }
  const ext = {};
  if (rnd() < 0.5) ext.pain = Math.floor(rnd() * 11);
  if (rnd() < 0.4) ext.mucus = pick(['da','ne']);
  if (rnd() < 0.3) ext.weightloss = pick(['da','ne']);
  if (rnd() < 0.4) ext.duration = pick(['d_today','d_4_7','d_3w_plus']);
  const bristol = rnd() < 0.7 ? 1 + Math.floor(rnd() * 7) : null;
  return { age: pick(['odrasla','dijete']), color, bristol, answers, ext };
}

const A = { da: 0, ne: 1, nesig: 2 };
const enc = i => {
  const c = i.color;
  return [...Q.map(q => A[i.answers[q]] ?? 3),
    { foto: 0, opis: 1, nema: 2 }[c.source], { dobar: 0, ogranicen: 1, nedovoljan: 2 }[c.grade] ?? 3,
    { nema: 0, djelimicna: 1, dovoljna: 2 }[c.coverage] ?? 3, c.marked || 0,
    CATS.reduce((m, k, j) => m | (c.cats.includes(k) ? 1 << j : 0), 0),
    i.bristol || 0, i.ext.pain ?? 99, +(i.ext.mucus === 'da'), +(i.ext.weightloss === 'da'),
    +(i.ext.duration === 'd_3w_plus')].join(' ');
};

if (!Number.isSafeInteger(N) || N < 1) throw Error("Invalid sample size");
const unique = new Map();
for (let i = 0; unique.size < N && i < 2 * N; i++) {
  const input = gen();
  unique.set(enc(input), input);
}
if (unique.size !== N) throw Error("Too few distinct model inputs");
const cases = [...unique.values()];
const expected = cases.map(i => { const l = decide(i).level; return l == null ? -1 : l; });
mkdirSync('.build', { recursive: true });
const lean = process.env.LEAN || 'lean';
execFileSync(lean, ['-o', '.build/Pravila.olean', 'Pravila.lean'], { stdio: 'inherit' });

const out = execFileSync(lean, ['--run', 'tools/Pokreni.lean'], { env: { ...process.env, LEAN_PATH: '.build' },
  input: [...unique.keys()].join('\n') + '\n', maxBuffer: 1 << 26 }).toString();
const lines = out.trim().split(/\r?\n/);
if (lines.length !== N || lines.some(x => !/^(?:-1|[0-4])$/.test(x))) throw Error("Unexpected Lean output");
const got = lines.map(Number);
let bad = 0;
for (let k = 0; k < N; k++) if (got[k] !== expected[k]) { if (bad++ < 5) console.log('RAZLIKA', JSON.stringify(cases[k]), 'JS', expected[k], 'Lean', got[k]); }
const dist = {}; for (const e of expected) dist[e] = (dist[e] || 0) + 1;
console.log(`Ulaza: ${N}, razlika: ${bad}. Raspodjela nivoa (−1 = bez nivoa):`, JSON.stringify(dist));
process.exit(bad ? 1 : 0);
