// Service Worker: rad bez interneta. Kešira samo programske fajlove aplikacije, nikad fotografije ni zdravstvene podatke.
// Ažuriranje: nova verzija se instalira u pozadini i aktivira tek kad korisnik izabere "Osvježi".
// Podaci dnevnika su u IndexedDB i ažuriranje ih ne dira.
const VERSION = 'provjera-stolice-v2.1.1-speech-fix-2';
const FILES = [
  './', './index.html', './manifest.webmanifest', './manifest.en.webmanifest', './css/app.css',
  './js/app.js', './js/i18n.js', './js/color.js', './js/image.js', './js/worker.js', './js/rules.js', './js/data.js',
  './js/store.js', './js/report.js', './js/pdf.js', './js/synth.js', './js/tests.js',
  './js/geometry.js', './js/colorstats.js', './js/tests-204.js', './js/tests-205.js',
  './js/i18n-en.js', './js/tests-210.js', './js/tests-211.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('provjera-stolice-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const allowed = FILES.some(f => new URL(f, self.registration.scope).href === req.url);
  if (!allowed && req.mode !== 'navigate') return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (allowed && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
  );
});
