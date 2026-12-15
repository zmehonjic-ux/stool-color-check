// Pokretanje: node tests/run-tests.mjs  (iz glavnog foldera aplikacije)
import { runAll } from '../js/tests.js';
import { encryptBackup, decryptBackup } from '../js/store.js';
import assert from 'node:assert/strict';
import { migrationFixtureTests } from './migracija-stvarni-zapisi.mjs';
import { i18nSourceTests } from './i18n-izvor.mjs';
import { releaseTests } from './izdanje-2.1.1.mjs';
const res = await runAll();
res.push(...migrationFixtureTests());
res.push(...i18nSourceTests());
res.push(...releaseTests());
const sample = JSON.stringify({app: 'provjera-stolice', entries: [], note: 'Sintetički test – čćžšđ'});
const password = 'test-only-password';
let encrypted;
async function check(name, fn) {
  const t = Date.now();
  try { await fn(); res.push({kind:'algoritam', suite:'Web Crypto (Node)', name, pass:true, ms:Date.now()-t}); }
  catch (e) { res.push({kind:'algoritam', suite:'Web Crypto (Node)', name, pass:false, err:e.message, ms:Date.now()-t}); }
}
await check('Šifrovanje i povrat originalnog teksta', async () => {
  encrypted = JSON.parse(await encryptBackup(sample,password));
  assert.equal(await decryptBackup(encrypted,password),sample);
});
await check('Pogrešna lozinka se odbija', async () => { assert.ok(encrypted); await assert.rejects(decryptBackup(encrypted,'wrong')); });
await check('Izmijenjeni šifrat se odbija', async () => {
  assert.ok(encrypted); const corrupt = structuredClone(encrypted);
  const bytes = Buffer.from(corrupt.data,'base64'); bytes[0] ^= 1; corrupt.data=bytes.toString('base64');
  await assert.rejects(decryptBackup(corrupt,password));
});
await check('Isti podaci daju različite salt/IV i šifrat', async () => {
  assert.ok(encrypted); const second=JSON.parse(await encryptBackup(sample,password));
  assert.notEqual(second.kdf.salt,encrypted.kdf.salt); assert.notEqual(second.cipher.iv,encrypted.cipher.iv); assert.notEqual(second.data,encrypted.data);
});
let fail = 0;
for (const r of res) {
  if (!r.pass) fail++;
  console.log(`${r.pass ? 'PROŠAO' : 'PAO   '}  [${r.kind}] ${r.suite} :: ${r.name}${r.pass ? '' : '\n        -> ' + r.err} (${r.ms} ms)`);
}
console.log(`\n${res.length - fail} od ${res.length} testova prošlo.`);
console.log('Napomena: testovi provjeravaju tehničku ispravnost na sintetičkim slikama i logiku pravila. Nisu klinička validacija.');
process.exit(fail ? 1 : 0);
