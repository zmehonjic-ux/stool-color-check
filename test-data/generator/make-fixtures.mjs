// Pravi sintetičke testne fotografije (PNG/JPEG) za UI testove. Nisu fotografije stvarne stolice.
// Synthetic test images for the UI tests (drawn scenes, NOT photos of real stool). Requires python3 + Pillow.
// Usage: node test-data/generator/make-fixtures.mjs <output-folder>
// The small fixtures are committed in test-data/fixtures; the large ones (6000x4500 JPEG, 51 MB fake JPEG,
// 21 MB import file) are generated here because they are too big for the repository.
import { render } from './scene.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const HERE = path.dirname(new URL(import.meta.url).pathname);
const save = (name, o, fmt = 'png', w = 960, h = 680) => {
  const { img, g } = render({ ...o, w, h });
  const raw = Buffer.alloc(w * h * 3);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j += 3) { raw[j] = img.data[i]; raw[j + 1] = img.data[i + 1]; raw[j + 2] = img.data[i + 2]; }
  execFileSync('python3', ['-I', path.join(HERE, 'save_img.py'), String(w), String(h), path.join(out, name), fmt], { input: raw });
  return { name, w, h, stool: g.stoolPoint, patch: g.patchPoint, white: g.whitePoint };
};
const meta = [
  save('smeda.png', { stool: [120, 72, 38] }),
  save('smeda-crvena-mrlja.png', { stool: [120, 72, 38], patch: [190, 30, 35], patchShare: 0.25, patchMode: 'blob' }),
  save('crna.jpg', { stool: [28, 24, 22] }, 'jpg'),
  save('smeda-toplo-svjetlo.jpg', { stool: [120, 72, 38], gains: [1.35, 1, 0.55] }, 'jpg'),
  save('tamna-fotografija.jpg', { stool: [120, 72, 38], exposure: 0.03 }, 'jpg'),
  save('velika-6000x4500.jpg', { stool: [120, 72, 38] }, 'jpg', 6000, 4500)
];
fs.writeFileSync(path.join(out, 'fixtures.json'), JSON.stringify(meta, null, 1));
fs.writeFileSync(path.join(out, 'nije-slika.txt'), 'ovo nije slika');
fs.writeFileSync(path.join(out, 'osteceno.jpg'), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]));
const fd = fs.openSync(path.join(out, 'prevelika-51mb.jpg'), 'w'); fs.writeSync(fd, Buffer.from([0xff, 0xd8, 0xff])); fs.ftruncateSync(fd, 51 * 1024 * 1024); fs.closeSync(fd);
// 21 MB JSON (prazan izvoz dopunjen razmacima) za test granice veličine uvoza.
fs.writeFileSync(path.join(out, 'uvoz-21mb.json'), Buffer.concat([Buffer.from('{"entries":[]}'), Buffer.alloc(21 * 1024 * 1024, 0x20)]));
// 2.1.1: hand-written import files (duplicates, malformed JSON, another app's export, XSS attempt) are kept in
// test-data/fixtures/ and copied here, so that the generated folder alone is enough for the browser tests.
const COMMITTED = path.join(HERE, '..', 'fixtures');
for (const f of fs.readdirSync(COMMITTED)) if (/^uvoz-.*\.json$/.test(f) && f !== 'uvoz-21mb.json') fs.copyFileSync(path.join(COMMITTED, f), path.join(out, f));
console.log(JSON.stringify(meta));
