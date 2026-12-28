/**
 * Registers the map tile-cache service worker (MAP P3).
 *
 * Client-only. Returns true once a controller is active (so the map can show
 * the "tiles cached for offline" hint), false where service workers are
 * unavailable or registration fails. Safe to call on every mount — the browser
 * dedupes registration of the same script URL.
 */
export async function registerTileCache(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }

  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    // An active controller means tiles will be intercepted and cached.
    if (navigator.serviceWorker.controller) return true;

    // First visit: wait briefly for the worker to take control.
    const ready = await navigator.serviceWorker.ready;
    return Boolean(ready.active);
  } catch {
    return false;
  }
}
