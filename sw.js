// Service worker: tiene l'app disponibile offline.
// Ad ogni nuova versione cambia CACHE, così i telefoni scaricano i file aggiornati.
const CACHE = 'palestra-v1.12.0';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'logic.js', 'data.js', 'omino.js', 'omino3d.js', 'anim.js', 'stretch-anim.js', 'stretch.js', 'vendor/chart.umd.js',
  'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/josefin-sans-latin-300-normal.woff2', 'fonts/josefin-sans-latin-600-normal.woff2', 'fonts/josefin-sans-latin-700-normal.woff2',
  'fonts/jost-latin-400-normal.woff2', 'fonts/jost-latin-500-normal.woff2', 'fonts/jost-latin-600-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Prima la rete (per ricevere gli aggiornamenti), poi la copia salvata se sei offline.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/schede/')) return; // le schede online non vanno in cache
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => list.length ? list[0].focus() : self.clients.openWindow('./')));
});
