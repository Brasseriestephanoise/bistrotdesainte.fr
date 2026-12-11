/* Service worker : l'appli s'ouvre aussitôt depuis le cache (même sans réseau), puis se met à jour en arrière-plan.
   Seuls les fichiers de l'appli sont gardés ; les données passent par le moteur et ne sont jamais mises en cache ici. */
var CACHE = 'bdr-v2.5.1';
var FICHIERS = ['./', 'index.html', 'app.css?v=v2.5.1', 'app.js?v=v2.5.1', 'menu-gabarit.js?v=v2.5.1', 'config.js?v=v2.5.1', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FICHIERS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(e.request, { ignoreSearch: u.pathname.slice(-1) === '/' }).then(function (enCache) {
      var reseau = fetch(e.request).then(function (r) { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(function () { return enCache; });
      return enCache || reseau;
    });
  }));
});
