/**
 * Rules behind the doctor and rescuer dashboards.
 * Who may read what is proven in supabase/tests/doctor_access.sql and rescue_access.sql.
 */

import test from 'node:test';
import assert from 'node:assert';
import { canJoinVisitCall, isDoctorProviderType, toPage } from '../../packages/api/src/provider/doctorRules.ts';
import { withOfferPreviews } from '../../packages/api/src/rescue/offers.ts';

test('Doctor: a call opens 10 minutes before the visit and closes an hour after', () => {
  const start = Date.parse('2026-12-24T10:00:00Z');
  const visit = { type: 'online', status: 'confirmed', startsAt: new Date(start).toISOString() } as const;
  const minutes = (n: number) => start + n * 60_000;

  assert.strictEqual(canJoinVisitCall(visit, minutes(-11)), false);
  assert.strictEqual(canJoinVisitCall(visit, minutes(-10)), true);
  assert.strictEqual(canJoinVisitCall(visit, minutes(60)), true);
  assert.strictEqual(canJoinVisitCall(visit, minutes(61)), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, status: 'pending' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, status: 'cancelled_by_owner' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, type: 'slot' }, start), false);
  assert.strictEqual(canJoinVisitCall({ ...visit, startsAt: null }, start), false);
});

test('Doctor: only businesses run by doctors use the doctor dashboard', () => {
  assert.strictEqual(isDoctorProviderType('freelance_vet'), true);
  assert.strictEqual(isDoctorProviderType('pet_shop'), false);
  assert.strictEqual(isDoctorProviderType(null), false);
});

test('Paging: the extra row only says that another page follows', () => {
  assert.deepStrictEqual(toPage([1, 2, 3], 2), { items: [1, 2], hasMore: true });
  assert.deepStrictEqual(toPage([1, 2], 2), { items: [1, 2], hasMore: false });
});

test('Rescuer: an offer shows its preview, an accepted case its full report', () => {
  const preview = {
    assignment_id: 'offer',
    report_id: 'report-1',
    species: 'dog',
    approx_lat: 23.71,
    approx_lng: 90.41,
  };
  const items = withOfferPreviews(
    [
      { id: 'offer', status: 'offered', rescue_case: { id: 'case-1', report: null } },
      { id: 'mine', status: 'accepted', rescue_case: { id: 'case-2', report: { id: 'report-2', contact_phone: '+8801700000000' } } },
      { id: 'withdrawn', status: 'withdrawn', rescue_case: { id: 'case-3', report: null } },
      { id: 'hidden', status: 'offered', rescue_case: null },
    ],
    [preview]
  );

  assert.deepStrictEqual(items.map((i) => i.assignment.id), ['offer', 'mine']);
  assert.strictEqual(items[0]!.report.id, 'report-1');
  assert.strictEqual(items[0]!.report.contact_phone, null);
  assert.strictEqual(items[0]!.report.lat, 23.71);
  assert.strictEqual(items[1]!.report.contact_phone, '+8801700000000');
});
