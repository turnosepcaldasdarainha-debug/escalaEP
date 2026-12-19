const CACHE_NAME = 'escala-ep-v1-2-18';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/turnos-reader.js',
  './js/escala-engine.js',
  './js/backup-excel.js',
  './js/app.js',
  './LogoEPCR-192.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
