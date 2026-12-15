// Minimalni PDF generator bez biblioteka: svaka stranica je jedna JPEG slika (A4).
// Stranice se crtaju na canvasu (report.js), pa se slova č, ć, đ, š, ž prikazuju ispravno.
// 2.0.4: preko slike se dodaje NEVIDLJIV tekstualni sloj (način iscrtavanja 3 Tr), da se tekst može označiti,
// kopirati i pretraživati. Vidljivi izgled ostaje slika; tekstualni sloj ne mijenja ono što se vidi.
// Font: standardni Helvetica (nije ugrađen; za nevidljiv tekst se glifovi ne iscrtavaju). Kodiranje:
// WinAnsi + /Differences za znakove koji u WinAnsi ne postoje (č, ć, đ, Č, Ć, Đ, ostali po potrebi),
// a /ToUnicode CMap omogućava ispravno izdvajanje teksta. Širine glifova (/Widths) mjeri canvas istim fontom
// kojim je stranica nacrtana, pa se označeni tekst poklapa sa slikom.

// WinAnsi (CP1252) znakovi iznad 0x7F.
const CP1252 = { 0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6, 0x89: 0x2030, 0x8A: 0x0160, 0x8B: 0x2039, 0x8C: 0x0152, 0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201C, 0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A, 0x9C: 0x0153, 0x9E: 0x017E, 0x9F: 0x0178 };
const UNI2WIN = new Map();
for (let c = 0x20; c <= 0x7E; c++) UNI2WIN.set(c, c);
for (let c = 0xA0; c <= 0xFF; c++) UNI2WIN.set(c, c);
for (const [k, v] of Object.entries(CP1252)) UNI2WIN.set(v, +k);
// Slobodni kodovi za dodatne znakove (nekorišteni u WinAnsi, pa kontrolni kodovi).
const FREE = [0x81, 0x8D, 0x8F, 0x90, 0x9D, 0x7F, ...Array.from({ length: 31 }, (_, i) => i + 1)];
const NAMES = { 0x010D: 'ccaron', 0x0107: 'cacute', 0x0111: 'dcroat', 0x010C: 'Ccaron', 0x0106: 'Cacute', 0x0110: 'Dcroat' };

// Kodiranje teksta jednog dokumenta: jedan zajednički skup kodova za sve stranice.
export function makeEncoding() {
  const extra = new Map(); // unicode -> kod
  const code = cp => {
    if (UNI2WIN.has(cp)) return UNI2WIN.get(cp);
    if (extra.has(cp)) return extra.get(cp);
    if (extra.size >= FREE.length || cp > 0xFFFF) return 0x3F; // '?'
    const c = FREE[extra.size]; extra.set(cp, c); return c;
  };
  const encode = s => { const out = []; for (const ch of String(s)) out.push(code(ch.codePointAt(0))); return out; };
  return { encode, extra };
}
const hex = bytes => '<' + bytes.map(b => b.toString(16).padStart(2, '0')).join('') + '>';
const f2 = v => (Math.round(v * 100) / 100).toString();

export function buildPdf(pages, title = 'Izvjestaj', opts = {}) {
  const enc = new TextEncoder();
  const chunks = []; let len = 0; const offsets = [];
  const push = b => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); len += u.length; };
  const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const PW = 595.28, PH = 841.89;
  const n = pages.length;
  const hasText = pages.some(p => p.text && p.text.length) && typeof opts.measure === 'function';
  const E = makeEncoding();
  // Tekstualni sloj: kodiranje svih redova prije pisanja (da /Differences i /ToUnicode budu potpuni).
  const runs = pages.map(p => hasText && p.text ? p.text.map(r => ({ ...r, codes: E.encode(r.s) })) : []);
  // Objekti: 1 katalog, 2 stranice, 3 info, [4 F1, 5 F2, 6 ToUnicode], zatim po stranici: page, content, image
  const base = hasText ? 7 : 4;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  const kids = pages.map((_, i) => `${base + i * 3} 0 R`).join(' ');
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  const ascii = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/g, 'dj').replace(/\u0110/g, 'Dj');
  const safeTitle = ascii(title).replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '');
  // 2.1.0: naziv programa u metapodacima prema jeziku (opts.producer); podrazumijevano kao ranije.
  const safeProducer = ascii(opts.producer || 'Provjera stolice').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '');
  obj(3, () => push(`<< /Title (${safeTitle}) /Producer (${safeProducer}) >>`));
  if (hasText) {
    const used = new Map(); // kod -> unicode
    for (const [cp, c] of UNI2WIN) used.set(c, cp);
    for (const [cp, c] of E.extra) used.set(c, cp);
    const diffs = [...E.extra].map(([cp, c]) => `${c} /${NAMES[cp] || 'uni' + cp.toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
    const widths = bold => { const w = []; for (let c = 1; c <= 255; c++) { const cp = used.get(c); w.push(cp == null ? 0 : Math.round(opts.measure(String.fromCodePoint(cp), bold))); } return w.join(' '); };
    for (const [num, bold] of [[4, false], [5, true]]) obj(num, () => push(`<< /Type /Font /Subtype /Type1 /BaseFont /${bold ? 'Helvetica-Bold' : 'Helvetica'} /FirstChar 1 /LastChar 255 /Widths [${widths(bold)}] /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding${diffs ? ` /Differences [${diffs}]` : ''} >> /ToUnicode 6 0 R >>`));
    const map = [...used].filter(([c]) => c >= 1).sort((a, b) => a[0] - b[0]);
    const lines = [];
    for (let i = 0; i < map.length; i += 100) { const part = map.slice(i, i + 100); lines.push(`${part.length} beginbfchar`, ...part.map(([c, u]) => `<${c.toString(16).padStart(2, '0')}> <${u.toString(16).toUpperCase().padStart(4, '0')}>`), 'endbfchar'); }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<01> <FF>\nendcodespacerange\n${lines.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    obj(6, () => { push(`<< /Length ${cmap.length} >>\nstream\n`); push(cmap); push('\nendstream'); });
  }
  pages.forEach((p, i) => {
    const pn = base + i * 3, cn = pn + 1, im = pn + 2;
    const fonts = hasText ? ' /Font << /F1 4 0 R /F2 5 0 R >>' : '';
    obj(pn, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${im} 0 R >>${fonts} >> /Contents ${cn} 0 R >>`));
    let content = `q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
    if (runs[i].length) {
      // Koordinate canvasa (piksel, ishodište gore lijevo, y = osnovna linija) -> PDF tačke (ishodište dolje lijevo).
      const sx = PW / p.w, sy = PH / p.h;
      const t = ['BT 3 Tr'];
      for (const r of runs[i]) t.push(`/${r.bold ? 'F2' : 'F1'} ${f2(r.size * sy)} Tf 1 0 0 1 ${f2(r.x * sx)} ${f2(PH - r.y * sy)} Tm ${hex(r.codes)} Tj`);
      t.push('ET');
      content += '\n' + t.join('\n');
    }
    obj(cn, () => { push(`<< /Length ${content.length} >>\nstream\n`); push(content); push('\nendstream'); });
    obj(im, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg); push('\nendstream');
    });
  });
  const total = base + n * 3;
  const xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) x += String(offsets[k]).padStart(10, '0') + ' 00000 n \n';
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
