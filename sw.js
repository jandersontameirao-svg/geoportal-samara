/* Service Worker — Geoportal Arqueológico MS
   Estratégia:
   - App shell (HTML/CSS/JS/dados/ícones) e libs de CDN: cache-first (funciona offline).
   - Tiles de mapa (Esri/IBGE): stale-while-revalidate, para que áreas já visitadas
     fiquem disponíveis offline em campo. Não há pré-download de todo o estado. */
var VERSION = "geoportal-v1";
var SHELL = VERSION + "-shell";
var TILES = VERSION + "-tiles";

var SHELL_ASSETS = [
  "./", "./index.html", "./css/style.css",
  "./js/app.js", "./data/sites.js", "./data/ms_uf.js", "./data/lt_230kv.js",
  "./manifest.json", "./favicon.svg", "./favicon-32.png",
  "./img/icons/icon-192.png", "./img/icons/icon-512.png",
  "./img/logos/neoenergia.png", "./img/logos/grupo-arqueo.png", "./img/logos/iphan.png",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css",
  "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css",
  "https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(SHELL).then(function (c) {
      // addAll falha se algum recurso não responder; adiciona um a um tolerando falhas
      return Promise.all(SHELL_ASSETS.map(function (u) {
        return c.add(new Request(u, { mode: "no-cors" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf(VERSION) !== 0) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isTile(url) {
  return /server\.arcgisonline\.com/.test(url) ||
         /geoservicos\.ibge\.gov\.br/.test(url) ||
         /tile/.test(url);
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = req.url;

  if (isTile(url)) {
    // stale-while-revalidate para tiles
    e.respondWith(
      caches.open(TILES).then(function (cache) {
        return cache.match(req).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
            return res;
          }).catch(function () { return hit; });
          return hit || net;
        });
      })
    );
    return;
  }

  var sameOrigin = (new URL(url).origin === self.location.origin);

  if (sameOrigin) {
    // Arquivos próprios (HTML/CSS/JS/dados/ícones): network-first.
    // Online sempre serve a versão fresca (sem dado velho após deploy);
    // offline cai no cache. Atualiza o cache a cada acesso bem-sucedido.
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(SHELL).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("./index.html");
        });
      })
    );
    return;
  }

  // Libs de CDN (versionadas, imutáveis): cache-first.
  e.respondWith(
    caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && (res.ok || res.type === "opaque")) {
          var copy = res.clone();
          caches.open(SHELL).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
