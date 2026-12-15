// Izvještaj za ljekara: samo zabilježeni podaci, bez dijagnoza. Tekst, HTML pregled i PDF (canvas -> JPEG -> PDF).

import { t, fmtDate, fmtDateTime, fmtNum } from './i18n.js';
import { stats, SYMPTOMS, hasSymptom, dayNum } from './data.js';
import { EMERGENCY } from './rules.js';
import { buildPdf } from './pdf.js';

export function buildReport(entries, from, to) {
  const list = entries.filter(e => e.date >= from && e.date <= to).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const days = Math.max(1, dayNum(to) - dayNum(from) + 1);
  const st = stats(list, days, to);
  const withEntries = st.perDay.filter(d => d.count > 0);
  const counts = withEntries.map(d => d.count);
  const colorQ = {};
  for (const e of list) for (const c of e.color.cats) {
    const q = e.color.source === 'foto' ? (e.color.grade || '?') : 'opis';
    colorQ[c] = colorQ[c] || {}; colorQ[c][q] = (colorQ[c][q] || 0) + 1;
  }
  const em = {};
  for (const e of list) for (const k of EMERGENCY) if (e.answers[k] === 'da') em[k] = (em[k] || 0) + 1;
  const texts = k => [...new Set(list.map(e => e.ext[k]).filter(Boolean))];
  return {
    from, to, n: list.length, list, st,
    freq: { avg: counts.length ? (counts.reduce((a, b) => a + b, 0) / days) : 0, max: counts.length ? Math.max(...counts) : 0, days: withEntries.length },
    colorQ, em, meds: texts('meds'), diet: texts('diet'), notes: list.filter(e => e.ext.notes).map(e => `${fmtDate(e.date)} ${e.time}: ${e.ext.notes}`)
  };
}

const qName = q => q === 'opis' ? t('rp_manual') : q === '?' ? '—' : t('q_' + q);
const symList = e => SYMPTOMS.filter(s => hasSymptom(e, s) && s !== 'susColor').map(s => t('sym_' + s)).concat(e.ext.pain != null ? [t('rp_pain_item', { v: e.ext.pain })] : []);

// Struktura blokova koju koriste i HTML pregled i PDF.
export function reportBlocks(r, now = new Date()) {
  const B = [];
  const h = s => B.push({ type: 'h', s }), p = s => B.push({ type: 'p', s }), li = s => B.push({ type: 'li', s });
  B.push({ type: 'title', s: t('rp_head') });
  p(t('rp_period', { a: fmtDate(r.from), b: fmtDate(r.to) }) + ' · ' + t('rp_generated', { d: fmtDateTime(now) }));
  B.push({ type: 'note', s: t('rp_disclaimer') });
  h(t('rp_entries', { n: r.n }));
  p(t('rp_freq', { avg: fmtNum(r.freq.avg, 1), max: r.freq.max, d: r.freq.days }));
  h(t('rp_bristol'));
  const bt = r.st.bristol.reduce((a, b) => a + b, 0);
  if (!bt) p(t('rp_none'));
  r.st.bristol.forEach((n, i) => { if (n) li(`${t('sh_type', { n: i + 1 })} (${t('b' + (i + 1))}): ${n}`); });
  h(t('rp_colors'));
  const cq = Object.entries(r.colorQ);
  if (!cq.length) p(t('rp_none'));
  for (const [c, qs] of cq) li(`${t('cat_' + c)}: ${Object.values(qs).reduce((a, b) => a + b, 0)} (${Object.entries(qs).map(([q, n]) => `${qName(q)} ${n}`).join(', ')})`);
  h(t('rp_em'));
  const em = Object.entries(r.em);
  if (!em.length) p(t('rp_none'));
  for (const [k, n] of em) li(`${t(k)} ${n}`);
  h(t('rp_sym'));
  const sy = SYMPTOMS.filter(s => s !== 'susColor' && r.st.symptoms[s]);
  if (!sy.length) p(t('rp_none'));
  for (const s of sy) li(`${t('sym_' + s)}: ${r.st.symptoms[s]}`);
  if (r.st.pain) p(`${t('rp_pain')}: ` + t('stat_pain', { max: r.st.pain.max, avg: fmtNum(r.st.pain.avg, 1), n: r.st.pain.n }));
  h(t('rp_meds')); if (!r.meds.length) p(t('rp_none')); r.meds.forEach(li);
  h(t('rp_diet')); if (!r.diet.length) p(t('rp_none')); r.diet.forEach(li);
  h(t('rp_notes')); if (!r.notes.length) p(t('rp_none')); r.notes.forEach(li);
  h(t('rp_table'));
  B.push({ type: 'note', s: t('rp_level_note') });
  B.push({ type: 'table', head: [t('th_date'), t('th_color'), t('th_bristol'), t('th_sym'), t('th_level')],
    rows: r.list.map(e => [
      `${fmtDate(e.date)} ${e.time}`,
      e.color.cats.length ? e.color.cats.map(c => t('cat_' + c)).join(' + ') + (e.color.source === 'foto' && e.color.grade ? ` (${qName(e.color.grade)}${e.color.coverage ? ', ' + t('rp_cov', { c: t('cov_' + e.color.coverage) }) : ''})` : e.color.source === 'opis' ? ` (${t('rp_manual')})` : '') : '—',
      e.bristol ? String(e.bristol) : '—',
      symList(e).join(', ') || '—',
      e.level == null ? '—' : t('lvl' + e.level)
    ]) });
  return B;
}

export function blocksToText(B) {
  return B.map(b => b.type === 'title' ? b.s.toUpperCase() + '\n' : b.type === 'h' ? '\n' + b.s : b.type === 'li' ? '• ' + b.s : b.type === 'table' ? [b.head.join(' | '), ...b.rows.map(r => r.join(' | '))].join('\n') : b.s).join('\n');
}

// PDF: stranice A4 nacrtane na canvasu u 150 dpi, uz nevidljiv tekstualni sloj (selektabilan i pretraživ tekst, 2.0.4).
export async function blocksToPdf(B) {
  const W = 1240, H = 1754, M = 100, font = 'Arial, Helvetica, sans-serif';
  const pages = [], texts = []; let c, x, y, txt;
  const newPage = () => { c = document.createElement('canvas'); c.width = W; c.height = H; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.textBaseline = 'top'; y = M; pages.push(c); txt = []; texts.push(txt); };
  // Crta tekst i pamti ga za tekstualni sloj PDF-a (y osnovne linije = vrh + ascent fonta).
  const put = (g, list, s, px, py, size, bold) => { g.fillText(s, px, py); const a = g.measureText(s).alphabeticBaseline; list.push({ s, x: px, y: py + (Number.isFinite(a) && a ? Math.abs(a) : 0.9 * size), size, bold }); };
  const wrap = (s, size, weight = 400, indent = 0, lh = 1.35) => {
    x.font = `${weight} ${size}px ${font}`;
    const words = String(s).split(/\s+/); let line = '';
    const lines = [];
    for (const w of words) { const test = line ? line + ' ' + w : w; if (x.measureText(test).width > W - 2 * M - indent && line) { lines.push(line); line = w; } else line = test; }
    if (line) lines.push(line);
    for (const l of lines) { if (y + size * lh > H - M) newPage(), x.font = `${weight} ${size}px ${font}`; put(x, txt, l, M + indent, y, size, weight >= 700); y += size * lh; }
  };
  newPage();
  for (const b of B) {
    if (b.type === 'title') { wrap(b.s, 40, 700); y += 10; }
    else if (b.type === 'h') { y += 18; if (y > H - M - 80) newPage(); wrap(b.s, 26, 700); y += 4; }
    else if (b.type === 'p') wrap(b.s, 22);
    else if (b.type === 'note') { x.fillStyle = '#333'; wrap(b.s, 20, 400); x.fillStyle = '#000'; y += 6; }
    else if (b.type === 'li') wrap('• ' + b.s, 22, 400, 10);
    else if (b.type === 'table') {
      const cols = [230, 290, 90, 270, 160];
      const row = (cells, bold) => {
        x.font = `${bold ? 700 : 400} 19px ${font}`;
        const wrapped = cells.map((s, i) => { const out = []; let line = ''; for (const w of String(s).split(/\s+/)) { const tst = line ? line + ' ' + w : w; if (x.measureText(tst).width > cols[i] - 12 && line) { out.push(line); line = w; } else line = tst; } out.push(line); return out; });
        const hgt = Math.max(...wrapped.map(w => w.length)) * 25 + 10;
        if (y + hgt > H - M) newPage(), x.font = `${bold ? 700 : 400} 19px ${font}`;
        let cx = M;
        wrapped.forEach((w, i) => { w.forEach((l, k) => { if (l) put(x, txt, l, cx + 4, y + 5 + k * 25, 19, bold); }); cx += cols[i]; });
        y += hgt; x.fillRect(M, y - 2, W - 2 * M, 1);
      };
      row(b.head, true);
      for (const r of b.rows) row(r, false);
    }
  }
  const n = pages.length;
  pages.forEach((pg, i) => { const g = pg.getContext('2d'); g.font = `400 18px ${font}`; g.fillStyle = '#555'; put(g, texts[i], t('rp_page', { n: i + 1, m: n }) + ' · ' + t('app_name'), M, H - M + 30, 18, false); });
  const jpegs = [];
  for (const pg of pages) {
    const blob = await new Promise(res => pg.toBlob(res, 'image/jpeg', 0.88));
    jpegs.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: W, h: H, text: texts[jpegs.length] });
  }
  // Širine znakova (1/1000 veličine fonta) istim fontom kojim je stranica nacrtana.
  const mc = document.createElement('canvas').getContext('2d');
  const measure = (ch, bold) => { mc.font = `${bold ? 700 : 400} 100px ${font}`; return mc.measureText(ch).width * 10; };
  return new Blob([buildPdf(jpegs, t('rp_head'), { measure, producer: t('app_name') })], { type: 'application/pdf' });
}
