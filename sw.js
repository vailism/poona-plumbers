const CACHE_NAME = 'poona-plumbers-v6';
const STATIC_ASSETS = [
  './',
  'index.html',
  'style.css',
  'script.js',
  'favicon.svg',
  'PP.png',
  'logo.webp',
  'manifest.json',
  'vendor/lucide.min.js',
  'fonts/inter.woff2',
  'fonts/noto-devanagari.woff2',
  'fonts/plusjakartasans.woff2',
  'images/plumbing-consultation.webp',
  'images/bathroom-interior.webp',
  'images/tap-faucet-repair-v2.webp',
  'images/wash-basin-repair.webp',
  'images/leakage.webp',
  'images/shower-and-diverter.webp',
  'images/water-heater-repair-services.webp',
  'images/sink.webp',
  'images/jet-spray-repair.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key.startsWith('poona-plumbers-') && key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Network-First for HTML navigation
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./')))
    );
    return;
  }

  // Cache-First for local static assets and fonts
  if (
    url.origin === self.location.origin ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('unpkg.com')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        });
      })
    );
  }
});

