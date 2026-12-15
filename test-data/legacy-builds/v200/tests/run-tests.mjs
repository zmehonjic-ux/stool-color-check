// Pokretanje: node tests/run-tests.mjs  (iz glavnog foldera aplikacije)
import { runAll } from '../js/tests.js';
const res = runAll();
let fail = 0;
for (const r of res) {
  if (!r.pass) fail++;
  console.log(`${r.pass ? 'PROŠAO' : 'PAO   '}  [${r.kind}] ${r.suite} :: ${r.name}${r.pass ? '' : '\n        -> ' + r.err} (${r.ms} ms)`);
}
console.log(`\n${res.length - fail} od ${res.length} testova prošlo.`);
console.log('Napomena: testovi provjeravaju tehničku ispravnost na sintetičkim slikama i logiku pravila. Nisu klinička validacija.');
process.exit(fail ? 1 : 0);
