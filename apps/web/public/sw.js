/*
 * Pranora service worker: map tile cache (MAP P3) and push notifications
 * ------------------------------------------------------------------
 * A small, self-contained service worker that caches MapLibre raster map tiles
 * so the nearby map still renders over areas the user has already panned when
 * they lose connectivity — important for rural / low-bandwidth users.
 *
 * Scope is intentionally narrow: it ONLY touches raster tile requests from the
 * known tile hosts. Every other request (app pages, API calls, Supabase) is
 * left untouched and goes straight to the network, so this cannot interfere
 * with auth, data freshness, or navigation. Cached tiles are capped with a
 * simple FIFO/LRU-ish trim to bound storage.
 */

const TILE_CACHE = 'pranora-map-tiles-v1';
const MAX_TILES = 400;

// Hosts whose raster tiles we cache. Keep this list in sync with the tile
// sources configured in features/map/ClinicMap.tsx.
const TILE_HOSTS = ['tile.openstreetmap.org', 'api.maptiler.com'];

self.addEventListener('install', () => {
  // Activate immediately so the map can start caching on first visit.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from older versions of this worker.
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('pranora-map-tiles-') && k !== TILE_CACHE).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

function isTileRequest(url) {
  if (!TILE_HOSTS.includes(url.hostname)) return false;
  // OSM: /{z}/{x}/{y}.png ; MapTiler tiles end in an image extension too.
  return /\.(png|jpe?g|webp|pbf)(\?|$)/i.test(url.pathname) || url.hostname === 'tile.openstreetmap.org';
}

// Keep the tile cache from growing without bound. Oldest entries go first.
async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_TILES) return;
  const excess = keys.length - MAX_TILES;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (!isTileRequest(url)) return; // Everything else: default network handling.

  // Cache-first, revalidate in the background (stale-while-revalidate).
  event.respondWith(
    (async () => {
      const cache = await caches.open(TILE_CACHE);
      const cached = await cache.match(req);

      const network = fetch(req)
        .then((res) => {
          // Store successful or opaque (cross-origin, no CORS) responses.
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(req, res.clone()).then(() => trimCache(cache)).catch(() => {});
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        // Serve cached tile now; refresh happens in the background.
        event.waitUntil(network);
        return cached;
      }

      const res = await network;
      if (res) return res;

      // Fully offline and never cached: let the map handle the missing tile.
      return Response.error();
    })()
  );
});

// ------------------------------------------------------------------
// Push notifications, sent by supabase/functions/send-push
// ------------------------------------------------------------------
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Shown below without its text: browsers take the permission away from a silent push
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Pranora', {
      lang: message.lang,
      tag: message.tag,
      icon: '/icons/icon-192.png',
      data: { url: message.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;

  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window' });
      const open = pages.find((page) => {
        const at = new URL(page.url);
        // With the query: it says which call a call room belongs to
        return at.pathname === url.pathname && at.search === url.search;
      });
      return open ? open.focus() : self.clients.openWindow(url.href);
    })()
  );
});
