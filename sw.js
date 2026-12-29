/* Cantiere in Tasca PRO · © 2026 parisottotanara-dev · Tutti i diritti riservati: vietato copiarlo o riusarlo senza permesso scritto (vedi LICENSE). */
// Funziona anche offline: prova la rete, se non c'è usa la copia salvata.
const CACHE = 'citpro-v36';
const CAL = 'citpro-cal'; // file calendario creati dall'app
const FILES = ['./', './index.html', './style.css', './privacy.html', './termini.html', './team.js', './demo.js', './app.js', './cestino.js', './ore.js', './account.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './preventivi.js', './vendor/jspdf.umd.min.js', './promemoria.js', './dacomprare.js', './bolle.js', './fatture.js', './firebase-config.js', './sync.js', './trades.js', './welcome.js', './photos.js', './cantieri.js', './manut.js', './dico.js', './cronologia.js', './home.js', './vendor/pdf-lib.min.js', './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('citpro-v') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return; // /__/ = pagine di accesso di Firebase: mai dalla memoria
  if (new URL(e.request.url).pathname.endsWith('version.txt')) return; // sempre dalla rete
  if (new URL(e.request.url).pathname.includes('/cal/')) { // file .ics da aprire nel Calendario
    e.respondWith(caches.open(CAL).then(c => c.match(e.request.url)).then(r => r || new Response('Non trovato', { status: 404 })));
    return;
  }
  e.respondWith(
    // 'no-cache': chiede sempre al server se il file è cambiato (niente versioni vecchie in memoria)
    (e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request, { cache: 'no-cache' })).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
// Tocco su una notifica: apre (o porta davanti) l'app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
