/* Service worker : l'appli s'ouvre depuis le cache même sans réseau ; seuls les fichiers de l'appli sont gardés (jamais les données).
   v2.6.8 : la page d'accueil (index.html) et config.js sont demandés d'abord au réseau (3 s au plus, sinon la copie gardée) :
   un seul rechargement suffit pour passer à une nouvelle version. Les autres fichiers portent le numéro de version dans leur
   adresse (app.js?v=…) : une nouvelle version les fait télécharger d'elle-même. La vérification de version (?verif=) va
   toujours au réseau et n'est jamais gardée. */
var CACHE = 'bdr-v2.6.8';
var FICHIERS = ['./', 'index.html', 'app.css?v=v2.6.8', 'app.js?v=v2.6.8', 'menu-gabarit.js?v=v2.6.8', 'config.js?v=v2.6.8', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
var DELAI_RESEAU = 3000;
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
  if (u.searchParams.has('verif')) return;
  var page = e.request.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname) || /\/config\.js$/.test(u.pathname);
  if (page) { e.respondWith(reseauDabord(e.request, u)); return; }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(e.request).then(function (enCache) {
      var reseau = fetch(e.request).then(function (r) { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(function () { return enCache; });
      return enCache || reseau;
    });
  }));
});
/** Réseau d'abord (sans le cache HTTP du navigateur), copie gardée si le réseau ne répond pas en 3 s ou est coupé. */
function reseauDabord(req, u) {
  return caches.open(CACHE).then(function (c) {
    var garde = function () { return c.match(req, { ignoreSearch: true }); };
    var reseau = fetch(u.href, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (r.redirected) return fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    });
    reseau.catch(function () { /* copie gardée utilisée */ });
    var delai = new Promise(function (ok) { setTimeout(ok, DELAI_RESEAU); }).then(garde).then(function (x) { return x || reseau; });
    return Promise.race([reseau, delai]).catch(function () { return garde().then(function (x) { return x || Response.error(); }); });
  });
}
