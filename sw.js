// Cache minimal pour l'usage hors ligne (les caches « muscu- » appartiennent à l'appli Muscu et ne sont pas touchés). Incrémenter VERSION à chaque déploiement.
const VERSION = 'v25';
const PHOTOS = 'photos'; // photos de produits : gardées d'une version à l'autre
const FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/motivation.js', 'js/profile.js', 'js/store.js', 'js/seed.js', 'js/off.js', 'js/sync.js', 'js/sound.js', 'js/version.js', 'js/scanner.js', 'js/ui/add.js', 'js/ui/dom.js', 'js/ui/foods.js', 'js/ui/fridge.js', 'js/ui/journal.js', 'js/ui/thumb.js', 'js/ui/photos.js', 'js/ui/rows.js', 'js/ui/meals.js', 'js/ui/motivation.js', 'js/ui/profile.js', 'js/ui/router.js', 'js/ui/scan.js', 'js/ui/settings.js', 'js/ui/store.js', 'js/ui/synchro.js', 'js/ui/track.js', 'vendor/zxing-library-0.21.3.min.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png'];

// « reload » : ne jamais précacher une copie périmée du cache HTTP.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== PHOTOS && !k.startsWith('muscu-')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache d'abord : ouverture immédiate, même avec un mauvais réseau, et fichiers toujours de la même version.
// Une mise à jour arrive par un nouveau sw.js (VERSION incrémentée), qui précharge tout puis recharge la page.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const { origin } = new URL(e.request.url);
  if (origin === 'https://images.openfoodfacts.org') {
    e.respondWith(caches.open(PHOTOS).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
