// Pravi standalone.html iz modularne verzije BEZ izmjene algoritama.
// Upotreba: node build-standalone.mjs <folder_aplikacije> <izlaz.html>
// Koraci: esbuild spaja ES module (app.js + dinamički import image.js/tests.js) u jedan modul,
// worker.js se spaja zasebno i pokreće iz Blob URL-a; CSS i ikone se ugrađuju (data: URL).
// Jedina izmjena izvornog teksta: new URL('./worker.js', import.meta.url) -> Blob URL ugrađenog workera,
// i uklanjanje <link rel="manifest"> (manifest nije dostupan bez servera).
// 2.0.2: ako index.html ima Content-Security-Policy, standalone dobija posebnu politiku: ugrađene skripte su dozvoljene
// samo preko SHA-256 otiska (bez 'unsafe-inline' za skripte), worker preko blob:, slike preko data:.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const require = createRequire(process.env.PW_NODE_MODULES ? path.join(process.env.PW_NODE_MODULES, 'x.js') : import.meta.url);
const esbuild = require('esbuild');
const [APP, OUT] = process.argv.slice(2);
const bundle = async entry => (await esbuild.build({ entryPoints: [path.join(APP, entry)], bundle: true, format: 'esm', write: false, minify: false, target: 'es2020', charset: 'utf8', legalComments: 'none' })).outputFiles[0].text;
let app = await bundle('js/app.js');
const worker = await bundle('js/worker.js');
const needle = /new URL\(\s*["']\.\/worker\.js["']\s*,\s*import\.meta\.url\s*\)/g;
const hits = (app.match(needle) || []).length;
if (hits !== 1) throw new Error('worker URL nije pronađen tačno jednom: ' + hits);
app = app.replace(needle, 'window.__STANDALONE_WORKER_URL__');
const workerB64 = Buffer.from(worker, 'utf8').toString('base64');
const esc = s => s.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const dataUrl = (f, mime) => `data:${mime};base64,${fs.readFileSync(path.join(APP, f)).toString('base64')}`;
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '<!-- standalone: manifest uklonjen (PWA instalacija i offline keš nisu dostupni) -->\n');
html = html.replace('href="icons/icon.svg"', `href="${dataUrl('icons/icon.svg', 'image/svg+xml')}"`)
  .replace('href="icons/icon-192.png"', `href="${dataUrl('icons/icon-192.png', 'image/png')}"`)
  .replace('href="icons/apple-touch-icon.png"', `href="${dataUrl('icons/apple-touch-icon.png', 'image/png')}"`);
const css = fs.readFileSync(path.join(APP, 'css/app.css'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="css\/app\.css">/, () => `<style>\n${css}\n</style>`);
const boot = `<script>\n// standalone: ugrađeni Web Worker (js/worker.js + image.js + color.js), pokreće se iz Blob URL-a\n(function(){try{var b=atob('${workerB64}');var u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);window.__STANDALONE_WORKER_URL__=URL.createObjectURL(new Blob([u],{type:'text/javascript'}));}catch(e){window.__STANDALONE_WORKER_URL__='about:blank';}})();\n</script>\n`;
const modBody = `\n${esc(app)}\n`;
html = html.replace(/<script type="module" src="js\/app\.js"><\/script>/, () => boot + `<script type="module">${modBody}</script>`);
const bootBody = boot.slice('<script>'.length, boot.lastIndexOf('</script>'));
const sha = t => `'sha256-${crypto.createHash('sha256').update(t, 'utf8').digest('base64')}'`;
const cspRe = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
if (cspRe.test(html)) {
  const csp = `default-src 'none'; script-src ${sha(bootBody)} ${sha(modBody)}; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'`;
  html = html.replace(cspRe, () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
}
if (/src="js\/|href="css\/|href="icons\//.test(html)) throw new Error('ostala je eksterna referenca');
const ver = (fs.readFileSync(path.join(APP, 'js/app.js'), 'utf8').match(/const VERSION = '([^']+)'/) || [])[1] || '?';
html = html.replace('<head>', '<head>\n<!-- Provjera stolice ' + ver + ': standalone build za testiranje (generisano build-standalone.mjs). Algoritmi nisu mijenjani. -->');
fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('standalone:', OUT, (html.length / 1024).toFixed(0) + ' KB; worker ' + (worker.length / 1024).toFixed(0) + ' KB; app ' + (app.length / 1024).toFixed(0) + ' KB');
