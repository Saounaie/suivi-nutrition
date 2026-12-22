// Cache minimal pour l'usage hors ligne (les caches « muscu- » appartiennent à l'appli Muscu et ne sont pas touchés). Incrémenter VERSION à chaque déploiement.
const VERSION = 'v20';
const FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/motivation.js', 'js/profile.js', 'js/store.js', 'js/seed.js', 'js/off.js', 'js/sync.js', 'js/sound.js', 'js/version.js', 'js/scanner.js', 'vendor/zxing-library-0.21.3.min.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png'];

// « reload » : ne jamais précacher une copie périmée du cache HTTP.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && !k.startsWith('muscu-')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache d'abord : ouverture immédiate, même avec un mauvais réseau, et fichiers toujours de la même version.
// Une mise à jour arrive par un nouveau sw.js (VERSION incrémentée), qui précharge tout puis recharge la page.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
