/* SailStrong service worker v4 — cache shell, per-asset install (no atomic addAll)
 * v4 changes vs v3: cache name bumped to "sailstrong-v4" so the activate handler
 * deletes any old "sailstrong-v3" cache cleanly on upgrade. No behaviour change
 * to the network-first-HTML / cache-first-everything-else strategy — that was
 * already correct per H2/M3 review (see docs/sailstrong_v3_test_state.md).
 */
var CACHE = "sailstrong-v4";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // Per-asset add: one 404 must NOT abort the others (addAll is atomic — addAll fail = empty cache).
      return Promise.all(ASSETS.map(function (a) {
        return c.add(a).catch(function (err) {
          // Surfaces a missing asset to anyone watching dev tools without breaking the whole install.
          console.warn("SW cache miss on install:", a, err);
        });
      }));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (k) {
          if (k !== CACHE) return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  // Network-first for HTML so updates land fast; cache-first for everything else.
  // If you later deploy under a subpath (e.g. /sailstrong/), add it to this check or use scope-aware logic.
  var url = new URL(e.request.url);
  var isHTML = e.request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname === "/" || url.pathname.endsWith("/");
  if (isHTML) {
    e.respondWith(
      fetch(e.request).then(function (resp) {
        if (resp && resp.status === 200) {
          var copy = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return resp;
      }).catch(function () {
        return caches.match(e.request).then(function (hit) {
          return hit || caches.match("./index.html");
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (resp) {
        if (resp && resp.status === 200 && resp.type === "basic") {
          var copy = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return resp;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});
