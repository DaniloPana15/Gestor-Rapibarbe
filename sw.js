const CACHE_VERSION = 'rapibarbe-pro-v19';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './xlsx-js-style.bundle.js',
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
  'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js',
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
  if (request.cache === 'no-store') return true;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return true;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.searchParams.has('netcheck')) return true;
  if (url.hostname === 'www.gstatic.com' && url.pathname.includes('generate_204')) return true;
  if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
    return true;
  }
  if (url.hostname.includes('firebaseio.com')) return true;
  return false;
}

async function fetchWithRaceTimeout(request, timeoutMs = 1100) {
  if (typeof AbortController === 'undefined') {
    return fetch(request);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch (e) {}
  }, timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const targetUrl = new URL(notifData.url || './', self.location.origin).href;

  event.waitUntil((async () => {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    for (const client of windowClients) {
      if (client.url && client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if (notifData.tab) {
          try {
            client.postMessage({ type: 'OPEN_ALERT_TAB', tab: notifData.tab });
          } catch (e) {}
        }
        return client;
      }
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
    return null;
  })());
});

self.addEventListener('fetch', (event) => {
  if (shouldBypassRequest(event.request)) return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // Navigation requests: fast network probe (1.1s max), instant fallback to cached index.html offline or on dead Wi-Fi
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      try {
        const networkResponse = await fetchWithRaceTimeout(event.request, 1100);
        if (networkResponse && networkResponse.ok) {
          cache.put('./index.html', networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        const cachedPage = await cache.match(event.request, { ignoreSearch: true });
        if (cachedPage) return cachedPage;
        const shellFallback = await cache.match('./index.html');
        if (shellFallback) return shellFallback;
        return new Response('<h1>Sin conexión</h1><p>Abrí Rapibarbe cuando tengas conexión una primera vez para habilitar el modo sin internet.</p>', {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Same-origin static assets (CSS, JS, manifest, icons): Stale-While-Revalidate for instant offline/mobile speed
  if (isSameOrigin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(event.request, { ignoreSearch: true });
      const networkPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            cache.put(event.request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      if (fresh) return fresh;
      return new Response('', { status: 504, statusText: 'Offline' });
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
