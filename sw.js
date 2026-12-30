const CACHE_NAME = 'sebi-master-v11';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './vendor/katex/katex.min.css',
  './vendor/katex/katex.min.js',
  './js/app.js',
  './js/data-loader.js',
  './js/math-render.js',
  './js/formula-drawer.js',
  './js/home-module.js',
  './js/ga-module.js',
  './js/quiz-hub.js',
  './js/descriptive-module.js',
  './js/syllabus-module.js',
  './js/settings-module.js',
  './plan_45d_p1_desc.json',
  './syllabus_p1_desc.md',
  './data/index.json',
  './data/days/day-01.json',
  './data/days/day-02.json',
  './data/days/day-03.json',
  './assets/icon-192.png',
  './assets/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(STATIC_ASSETS).catch(() => {})
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Immutable vendor & icons: cache-first for instant offline KaTeX
  if (url.pathname.includes('/vendor/') || url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // App shell & daily data: network-first with seamless offline fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
