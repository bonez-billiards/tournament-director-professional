// Tournament Director Professional - hardened offline Service Worker.
// A new cache name ensures the old empty HTML cannot be reused.
const CACHE = 'tdp-offline-v3-3to32-update2';
const APP_FILES = [
  './',
  './index.html',
  './engine.js',
  './manifest.webmanifest',
  './exact_27_to_32.json',
  ...Array.from({ length: 32 }, (_, i) => `./exact_${i + 33}.json`)
];

// Verify HTML content, not merely HTTP success. Avoid tying this to a
// particular build stamp so later releases can use the same SW logic.
async function validHTML(response) {
  if (!response || !response.ok) return false;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('text/html')) return false;
  const html = await response.clone().text();
  return html.length > 1000 && /<!doctype\s+html|<html[\s>]/i.test(html);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Fetch and verify each file before declaring installation complete.
      // In particular, never store empty/invalid application HTML.
      for (const file of APP_FILES) {
        const request = new Request(new URL(file, self.registration.scope), { cache: 'no-store' });
        const response = await fetch(request);
        if (!response.ok) throw new Error(`Offline install failed: ${file} (${response.status})`);
        if ((file === './' || file === './index.html') && !(await validHTML(response))) {
          throw new Error(`Offline install failed: invalid HTML in ${file}`);
        }
        await cache.put(request, response);
      }
      await self.skipWaiting();
    } catch (error) {
      // Do not leave a partial new cache behind after a failed install.
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    if (!(await validHTML(await cache.match('./index.html')))) {
      throw new Error('Activation blocked: cached application HTML is invalid');
    }
    // Only delete older caches belonging to this application.
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('tdp-offline-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Do not intercept other GitHub Pages repositories on the same origin.
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (event.request.mode === 'navigate') {
      try {
        const response = await fetch(event.request, { cache: 'no-store' });
        if (await validHTML(response)) return response;
      } catch (_) { /* Offline: use validated application shell. */ }
      const fallback = await cache.match('./index.html');
      if (await validHTML(fallback)) return fallback;
      const rootFallback = await cache.match('./');
      if (await validHTML(rootFallback)) return rootFallback;
      return Response.error();
    }

    const cached = await cache.match(event.request);
    if (cached) {
      if (!url.pathname.endsWith('/index.html') || await validHTML(cached)) return cached;
      await cache.delete(event.request);
    }
    const response = await fetch(event.request);
    if (response.ok &&
        (!url.pathname.endsWith('/index.html') || await validHTML(response))) {
      await cache.put(event.request, response.clone());
    }
    return response;
  })());
});
