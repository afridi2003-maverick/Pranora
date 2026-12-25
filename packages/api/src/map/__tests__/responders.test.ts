import test from 'node:test';
import assert from 'node:assert';
import { getNearbyRespondersWithFallback, findNearbyResponders } from '../index.ts';
import type { TypedSupabaseClient } from '../../client';

const DHAKA = { lat: 23.7465, lng: 90.3752 };

test('MAP P3: responder fallback returns sample responders sorted by distance (demo mode)', async () => {
  const responders = await getNearbyRespondersWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 50_000 },
    null
  );

  assert.ok(responders.length > 0, 'expected at least one sample responder');
  for (let i = 1; i < responders.length; i++) {
    assert.ok(
      responders[i]!.distance_meters >= responders[i - 1]!.distance_meters,
      'results must be sorted by distance ascending'
    );
  }
});

test('MAP P3: responder fallback exposes only approximate (grid-snapped) coordinates', async () => {
  const responders = await getNearbyRespondersWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 50_000 },
    null
  );

  for (const r of responders) {
    // Snapped to the 0.01 grid: lat/lng are multiples of 0.01.
    assert.ok(
      Math.abs(r.lat / 0.01 - Math.round(r.lat / 0.01)) < 1e-6,
      `lat ${r.lat} should be snapped to the 0.01 grid`
    );
    assert.ok(
      Math.abs(r.lng / 0.01 - Math.round(r.lng / 0.01)) < 1e-6,
      `lng ${r.lng} should be snapped to the 0.01 grid`
    );
  }
});

test('MAP P3: responder fallback respects the search radius', async () => {
  const tight = await getNearbyRespondersWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 1 },
    null
  );
  assert.equal(tight.length, 0, 'a 1 m radius should exclude all sample responders');
});

test('MAP P3: responder fallback filters by species', async () => {
  const birds = await getNearbyRespondersWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 50_000, species: 'rabbit' },
    null
  );
  assert.equal(birds.length, 0, 'no sample responder covers rabbits');
});

test('MAP P3: findNearbyResponders maps the RPC rows to lat/lng (live path)', async () => {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const fakeClient = {
    rpc: (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return Promise.resolve({
        data: [
          {
            rescuer_id: '11111111-1111-1111-1111-111111111111',
            approx_lat: 23.71,
            approx_lng: 90.41,
            approx_distance_m: 342,
            radius_km: 5,
            is_available: true,
            species: ['dog', 'cat'],
            display_name: 'Tahmid R.',
            avatar_url: null,
            active_cases_count: 2,
          },
        ],
        error: null,
      });
    },
  } as unknown as TypedSupabaseClient;

  const result = await findNearbyResponders(fakeClient, {
    lat: 23.71,
    lng: 90.41,
    radiusM: 5000,
  });

  assert.equal(calls[0]!.fn, 'nearby_responders', 'calls the nearby_responders RPC');
  assert.equal(result.length, 1);
  assert.equal(result[0]!.lat, 23.71);
  assert.equal(result[0]!.lng, 90.41);
  assert.equal(result[0]!.distance_meters, 342);
  assert.equal(result[0]!.display_name, 'Tahmid R.');
});
