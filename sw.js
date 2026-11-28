/* Ramz Notes — offline shell, v1 */
var CACHE = 'ramz-notes-v7';
var SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'reader.js', 'tracker.js', 'tracker.css', 'guide.html', 'tracker-import.js', 'letters.js', 'letters.css', 'letter-templates.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var same = e.request.url.indexOf(location.origin) === 0;
  e.respondWith(
    (same ? fetch(e.request) : caches.match(e.request).then(function (h) { return h || fetch(e.request); })).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return res;
    }).catch(function () { return caches.match(e.request); })
  );
});
