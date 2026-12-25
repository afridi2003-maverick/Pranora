import test from 'node:test';
import assert from 'node:assert';
import { getNearbyShopsWithFallback } from '../index.ts';

const DHAKA = { lat: 23.7465, lng: 90.3752 };

test('MAP P1: shop fallback returns pet_shop results sorted by distance (demo mode)', async () => {
  const shops = await getNearbyShopsWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 50_000, limit: 50 },
    null
  );

  assert.ok(shops.length > 0, 'expected at least one sample shop');
  assert.ok(
    shops.every((s) => s.type === 'pet_shop'),
    'every result should be a pet_shop'
  );

  // sorted ascending by distance
  for (let i = 1; i < shops.length; i++) {
    assert.ok(
      shops[i]!.distanceM >= shops[i - 1]!.distanceM,
      'results must be sorted by distance ascending'
    );
  }
});

test('MAP P1: shop fallback respects the search radius', async () => {
  const tight = await getNearbyShopsWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 1, limit: 50 },
    null
  );
  assert.equal(tight.length, 0, 'a 1 m radius should exclude all sample shops');
});

test('MAP P1: shop fallback honours the limit', async () => {
  const limited = await getNearbyShopsWithFallback(
    { lat: DHAKA.lat, lng: DHAKA.lng, radiusM: 50_000, limit: 1 },
    null
  );
  assert.equal(limited.length, 1, 'limit of 1 should return a single shop');
});
