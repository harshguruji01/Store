/**
 * sw.js — GuruStore Progressive Web App Service Worker
 * Caches only public app-shell assets.
 * NEVER caches admin.html, auth/API requests, or .apk files.
 */

const CACHE_NAME = 'gurustore-shell-v3';
const SHELL_ASSETS = [
  '/',
  '/offline.html',
  '/css/gurustore.css',
  '/js/gurustore-core.js',
  '/store.png?v=2',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never cache admin pages, Supabase APIs, or APK binaries
  if (
    url.pathname.includes('admin') ||
    url.hostname.includes('supabase.co') ||
    url.pathname.endsWith('.apk') ||
    url.pathname.endsWith('.exe')
  ) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('/offline.html');
        }
        return new Response('', { status: 503 });
      })
  );
});
