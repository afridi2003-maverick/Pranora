# Map offline support (MAP P3)

How the nearby map behaves on poor or no connectivity, and why mobile and web
differ. Companion to [google-maps-setup.md](./google-maps-setup.md).

## What "offline" means here

Two independent things can be cached:

1. **Results** — the nearby clinics/shops list for an area. Cached already
   (MAP-12) via `packages/api/src/map/cache.ts` (`saveNearbyCache` /
   `getNearbyCache`, localStorage on web, in-memory elsewhere). Both apps fall
   back to this when a fetch fails or `navigator.onLine` is false.
2. **Tiles** — the base map imagery itself. Added for web in P3; evaluated and
   deferred for mobile (below).

## Web — service-worker tile cache ✅

- `apps/web/public/sw.js` caches raster tiles from the configured hosts
  (`tile.openstreetmap.org`, `api.maptiler.com`) in a dedicated Cache Storage
  bucket, cache-first with background revalidation, capped at ~400 tiles.
- `apps/web/features/map/registerTileCache.ts` registers it; the map page calls
  it on mount and shows a "tiles cached for offline" hint once a controller is
  active.
- Effect: once a user has panned over an area online, that area's base map keeps
  rendering offline. New, never-viewed areas still can't draw tiles — the
  results fallback + area picker keep the page useful there.
- Scope is deliberately narrow: only tile requests are intercepted. App pages,
  API calls and Supabase traffic are untouched, so auth and data freshness are
  unaffected.

## Mobile — evaluated, deferred ⏸️

`apps/mobile/app/(tabs)/map.tsx` uses `react-native-maps` with
`PROVIDER_DEFAULT` (Google on Android, Apple on iOS). Findings:

- The native Google/Apple SDKs own tile fetching and their on-disk cache; there
  is **no supported API in Expo** to pre-seed or force-persist that cache for
  offline use. Google Maps' built-in "offline areas" are a Google Maps *app*
  feature, not exposed to the Maps SDK embedded here.
- A real offline base map would mean either:
  - switching the base layer to `<UrlTile>` / `<LocalTile>` with our own tiles
    cached through `expo-file-system`, or
  - moving to a MapLibre-based RN library (e.g. `@maplibre/maplibre-react-native`)
    with `OfflineManager` region packs.
  Both require a **custom dev build** (they don't work in Expo Go) and add native
  configuration and bundle weight — out of scope for P3.
- **Current mobile behaviour:** rely on the existing graceful degrade — the
  cascading area picker (division → district → upazila, offline-capable) plus
  the cached results banner. The base map may be blank offline, but the user can
  still pick an area and see cached nearby results and distances.

### If/when we pick this up
Prefer the MapLibre RN route for parity with web (same raster sources, same
`OfflineManager` concept), gated behind a dev build and a feature flag.
