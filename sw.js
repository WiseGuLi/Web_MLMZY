/* GuLi 马列毛主义学习站 PWA Service Worker (v100) */
self.addEventListener('install', function () {
    self.skipWaiting();
});

self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim());
});
