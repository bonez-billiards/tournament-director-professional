
const CACHE = 'tdp-offline-v4-3to32-rc3-protection';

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

// Check the network for HTML navigations so releases reach installed PWAs.
// If offline, use the precached application shell.
// Other same-origin assets stay cache-first for offline tournament operation.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (event.request.mode === 'navigate') {
      try {
        const response = await fetch(event.request, {cache: 'no-store'});
        if (response.ok) return response;
      } catch (_) { /* Offline: use installed shell. */ }
      return (await cache.match('./index.html')) ||
             (await cache.match('./')) ||
             Response.error();
    }

    const cached = await cache.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  })());
});
