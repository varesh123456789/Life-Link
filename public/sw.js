// LifeLink Service Worker
const CACHE_NAME = 'lifelink-v13';

// Core static shell assets to precache on install
const PRECACHE_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32x32.png',
  '/icons/favicon-16x16.png',
  '/icons/icon.svg',
];

// URLs/domains that should ALWAYS bypass the cache and go straight to network
const BYPASS_PATTERNS = [
  /supabase\.co/,
  /\/api\//,
  /\/auth\/v1\//,
  /\/rest\/v1\//,
  /\/realtime\/v1\//,
  /\/functions\/v1\//,
  /\/@vite/,
  /\/@react-refresh/,
  /\/@id\//,
  /\/@fs/,
  /\/__vite/,
  /\/src\//,
  /\/node_modules\//,
  /hot-update/,
  /trycloudflare\.com\/__vite/,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Precache core shell; don't fail install if non-critical asset fails
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[LifeLink SW] Non-critical asset precache error:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[LifeLink SW] Clearing old cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 1. Only handle GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 2. Ignore browser extensions, non-http(s), and WebSocket
  if (!url.protocol.startsWith('http')) return;

  // 3. Bypass live database, Supabase, auth, and Vite HMR requests
  const shouldBypass = BYPASS_PATTERNS.some((pattern) => pattern.test(req.url));
  if (shouldBypass) {
    return; // browser default network fetch
  }

  // 4. Navigation requests (HTML pages) -> Network-First with Cache fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const rootCached = await caches.match('/');
          if (rootCached) return rootCached;
          return new Response(
            `<!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>LifeLink - Offline</title>
              <style>
                body { background: #0d0d0d; color: #fff; font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; padding: 20px; }
                .card { max-width: 420px; padding: 32px; border: 1px solid #262626; border-radius: 16px; background: #171717; }
                h1 { color: #E11D48; font-size: 20px; margin-bottom: 8px; }
                p { color: #a3a3a3; font-size: 14px; line-height: 1.5; margin-bottom: 20px; }
                button { background: #E11D48; color: #fff; border: 0; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer; }
              </style>
            </head>
            <body>
              <div class="card">
                <h1>Emergency Network Offline</h1>
                <p>LifeLink could not connect to the network. Please check your internet connection and retry.</p>
                <button onclick="window.location.reload()">Retry Connection</button>
              </div>
            </body>
            </html>`,
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // 5. Static assets (images, fonts, scripts, css) -> Stale-While-Revalidate
  const isStaticAsset =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.woff2');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cachedResponse) => {
        const fetchPromise = fetch(req)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone));
            }
            return networkResponse;
          })
          .catch(() => cachedResponse || Response.error());

        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  // 6. Default: network with cache fallback (always resolve to a valid Response)
  event.respondWith(
    fetch(req).catch(async () => (await caches.match(req)) || Response.error())
  );
});

