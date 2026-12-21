import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listSitters,
  getSitterById,
  createSittingBooking,
  listMySittingBookings,
  cancelSittingBooking,
} from '../index.ts';

test('SVC-SIT: lists verified sitters with fallback', async () => {
  const sitters = await listSitters();
  assert.ok(sitters.length >= 4);
  assert.equal(sitters.every((s) => s.is_verified), true);
});

test('SVC-SIT: filters sitters by service type (e.g. dog_walking)', async () => {
  const walkers = await listSitters(null, { service_type: 'dog_walking' });
  assert.ok(walkers.length > 0);
  assert.equal(walkers.every((w) => w.service_types.includes('dog_walking')), true);
});

test('SVC-SIT: filters sitters by area (e.g. ধানমন্ডি)', async () => {
  const dhanmondiSitters = await listSitters(null, { area: 'ধানমন্ডি' });
  assert.ok(dhanmondiSitters.length > 0);
  assert.equal(dhanmondiSitters.some((s) => s.areas.some((a) => a.includes('ধানমন্ডি'))), true);
});

test('SVC-SIT: retrieves sitter by ID', async () => {
  const sitter = await getSitterById(null, 'e1111111-1111-1111-1111-111111111111');
  assert.notEqual(sitter, null);
  assert.equal(sitter?.full_name_en, 'Tanvir Ahmed');
});

test('SVC-SIT: creates and cancels a sitting booking', async () => {
  const res = await createSittingBooking(
    null,
    {
      sitter_id: 'e1111111-1111-1111-1111-111111111111',
      service_type: 'sitting_hourly',
      start_date: '2026-11-25',
      start_time: '10:00 AM',
      duration_hours: 3,
      payment_method: 'cash',
      address: 'House 12, Road 4, Dhanmondi',
    },
    'test-owner-id'
  );

  assert.notEqual(res.data, null);
  assert.equal(res.data?.duration_hours, 3);
  assert.equal(res.data?.total_price, 3 * 350);
  assert.equal(res.data?.status, 'pending');

  const bookingId = res.data!.id;
  const myBookings = await listMySittingBookings(null, 'test-owner-id');
  assert.equal(myBookings.some((b) => b.id === bookingId), true);

  const cancelRes = await cancelSittingBooking(null, bookingId, 'test-owner-id');
  assert.equal(cancelRes.success, true);
});
