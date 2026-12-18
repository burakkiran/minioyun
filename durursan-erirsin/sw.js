/* DURURSAN ERİRSİN! — servis çalışanı (ağ öncelikli, çevrimdışı yedek) */
var CACHE = 'erirsin-v1';
var FILES = ['./', './index.html', './style.css', './engine.js', './game.js', './manifest.json', './icon.svg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    // yalnız bu oyunun eski önbellekleri silinir (aynı origin'deki başka projelere dokunulmaz)
    return Promise.all(keys.filter(function (k) { return k.startsWith('erirsin-') && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); }
    return res;
  }).catch(function () {
    return caches.match(e.request).then(function (r) { return r || caches.match('./index.html'); });
  }));
});
