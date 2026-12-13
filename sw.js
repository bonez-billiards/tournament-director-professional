
const CACHE = 'tdp-offline-v2-3to32-rc1';

const APP_FILES = [
  './',
  './index.html',
  './engine.js',
  './manifest.webmanifest',
  './exact_27_to_32.json',
  ...Array.from(
    { length: 32 },
    (_, i) => `./exact_${i + 33}.json`
  )
];

// Install all required files before activating.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

// Remove old caches after successful installation.
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(key =>
            key.startsWith('tdp-') && key !== CACHE
          )
          .map(key => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// Serve cached application files first.
// Use the network only when a file is not cached.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Don't intercept unrelated websites.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);

      if (cached) return cached;

      const response = await fetch(event.request);

      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(event.request, response.clone());
      }

      return response;
    })()
  );
});
