import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRICTS,
  MAP_LAYERS,
  NO_PLACE_FILTERS,
  buildMapQuery,
  countPlaceFilters,
  parseMapQuery,
  searchAreas,
  searchPlaces,
} from '../index.ts';

const DHANMONDI = { lat: 23.7465, lng: 90.3752 };
const query = parseMapQuery('');

/** Stands in for the database: returns `found[radius]` places and remembers the calls. */
function fakeClient(found: Record<number, number>) {
  const calls: Array<Record<string, unknown>> = [];
  const client = {
    rpc: async (_name: string, args: Record<string, unknown>) => {
      calls.push(args);
      const rows = Array.from({ length: found[args.p_radius_m as number] ?? 0 }, (_, i) => ({
        location_id: `l${i}`, is_24h: i % 2 === 0, is_government: i === 0, fee_from: null, distance_m: i,
      }));
      return { data: rows, error: null };
    },
  };
  return { client: client as never, calls };
}

test('MAP-7: every emergency link used in the app opens emergency mode', () => {
  assert.equal(parseMapQuery('?emergency=true').emergency, true);
  assert.equal(parseMapQuery('?emergency=1').emergency, true);
  assert.equal(parseMapQuery('').emergency, false);
  assert.equal(buildMapQuery(parseMapQuery('?emergency=true')), '?emergency=true');
});

test('MAP: the address keeps the layer and filters, and ignores wrong values', () => {
  const text = '?service=grooming&open=1&open24=1&homeVisit=1&govt=govt&species=cat&maxFee=500&radius=10';
  assert.equal(buildMapQuery(parseMapQuery(text)), text);
  assert.equal(countPlaceFilters(parseMapQuery(text).filters), 7);
  assert.equal(parseMapQuery('?service=home_visit').filters.homeVisit, true);
  assert.equal(buildMapQuery(parseMapQuery('?service=x&species=lion&maxFee=-1&radius=900')), '');
});

test('MAP-7: emergency asks only for open emergency vets, whatever the filters say', async () => {
  const { client, calls } = fakeClient({ 5000: 3 });
  await searchPlaces({ layer: 'shop', emergency: true, filters: { ...NO_PLACE_FILTERS, radiusKm: 1 } }, DHANMONDI, client);
  assert.equal(calls[0]!.p_emergency, true);
  assert.equal(calls[0]!.p_open_now, true);
  assert.equal(calls[0]!.p_types, undefined);
  assert.equal(calls[0]!.p_radius_m, 5000);
});

test('MAP-8: the search widens only until enough is found, and a chosen distance is kept', async () => {
  const wide = fakeClient({ 5000: 1, 20000: 4 });
  const result = await searchPlaces(query, DHANMONDI, wide.client);
  assert.deepEqual([result.places.length, result.radiusKm, result.expanded], [4, 20, true]);
  assert.equal(wide.calls.length, 2);

  const fixed = fakeClient({ 5000: 1, 20000: 4 });
  const chosen = await searchPlaces({ ...query, filters: { ...NO_PLACE_FILTERS, radiusKm: 5 } }, DHANMONDI, fixed.client);
  assert.deepEqual([chosen.places.length, chosen.expanded, fixed.calls.length], [1, false, 1]);
});

test('MAP-10: each layer asks for its own kind of provider', async () => {
  const { client, calls } = fakeClient({ 5000: 3 });
  for (const layer of MAP_LAYERS) await searchPlaces({ ...query, layer }, DHANMONDI, client);
  assert.deepEqual(calls.map((c) => c.p_types), [undefined, ['groomer'], ['pet_shop'], ['boarding'], ['shelter']]);
  for (const layer of MAP_LAYERS) {
    assert.ok((await searchPlaces({ ...query, layer }, DHANMONDI, null)).places.length > 0, layer);
  }
});

test('MAP-3: a missing fee stays unknown instead of becoming a made-up price', async () => {
  const { client } = fakeClient({ 5000: 4 });
  const govt = { ...query, filters: { ...NO_PLACE_FILTERS, ownership: 'govt' as const, radiusKm: 5 } };
  const { places } = await searchPlaces(govt, DHANMONDI, client);
  assert.equal(places.length, 1);
  assert.equal(places[0]!.feeFrom, null);
});

test('MAP-4: every district has its own place inside Bangladesh', () => {
  for (const d of DISTRICTS) {
    assert.ok(d.lat > 20.5 && d.lat < 26.7 && d.lng > 88 && d.lng < 92.7, d.nameEn);
  }
  assert.equal(new Set(DISTRICTS.map((d) => `${d.lat},${d.lng}`)).size, DISTRICTS.length);
  assert.ok(searchAreas('রংপুর').find((a) => a.type === 'district')!.lat > 25);
});
