const CACHE_VERSION = 'rapibarbe-pro-v1';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './firebase-sync.js',
  './firebase-applet-config.json',
  './manifest.json',
  './logo-rapibarbe.png',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png'
];

const EXTERNAL_CACHE_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js',
  'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js',
  'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'generativelanguage.googleapis.com',
  'accounts.google.com',
  'apis.google.com',
  'api.jsonbin.io'
];

function shouldBypassRequest(request) {
  if (!request || request.method !== 'GET') return true;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return true;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
    return true;
  }
  if (url.hostname.includes('firebaseio.com')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.allSettled(
      APP_SHELL_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' })))
    );
    await Promise.allSettled(
      EXTERNAL_CACHE_ASSETS.map((asset) => cache.add(new Request(asset, { mode: 'cors' })))
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key !== CACHE_VERSION)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (shouldBypassRequest(event.request)) return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // Navigation requests: Network first, fallback immediately to cached index.html offline
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.ok) {
          const cache = await caches.open(CACHE_VERSION);
          cache.put('./index.html', networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        const cachedPage = await caches.match(event.request);
        if (cachedPage) return cachedPage;
        const shellFallback = await caches.match('./index.html');
        if (shellFallback) return shellFallback;
        return new Response('<h1>Sin conexión</h1><p>Abrí Rapibarbe cuando tengas conexión una primera vez para habilitar el modo sin internet.</p>', {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Same-origin static assets: Network-first with fast cache fallback (ensures fresh updates online + full offline speed)
  if (isSameOrigin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.ok) {
          cache.put(event.request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        const cached = await cache.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // Static CDNs (Google Fonts, Firebase JS ESM modules, XLSX, Mammoth): Cache-first + background refresh
  const isStaticCdn =
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('cdnjs.cloudflare.com') ||
    (url.hostname.includes('www.gstatic.com') && url.pathname.startsWith('/firebasejs/'));

  if (isStaticCdn) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(event.request);
      if (cached) {
        event.waitUntil(
          fetch(event.request)
            .then((fresh) => {
              if (fresh && fresh.ok) return cache.put(event.request, fresh.clone());
            })
            .catch(() => {})
        );
        return cached;
      }
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
          cache.put(event.request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
  }
});
