import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveryAddress, deliveryFee } from '../../packages/api/src/shop/address.ts';
import { DISTRICTS } from '../../packages/api/src/map/areas.ts';
import { awaitsApproval, cashDue, needsAdvance, orderAdvance } from '../../packages/api/src/shop/advance.ts';

test('the advance is the delivery fee in Dhaka and half of the total elsewhere', () => {
  assert.equal(orderAdvance(9200, 60), 60);
  assert.equal(orderAdvance(500, 120), 310);
  assert.equal(orderAdvance(501, 120), 311);
});

test('the delivery fee and the written address follow the district', () => {
  assert.deepEqual(DISTRICTS.filter((d) => deliveryFee(d.id) === 60).map((d) => d.nameEn), ['Dhaka']);
  assert.equal(DISTRICTS.length, 64);
  const sylhet = DISTRICTS.find((d) => d.nameEn === 'Sylhet')!;
  assert.equal(deliveryAddress(' House 1 ', sylhet.id), 'House 1, District: Sylhet, Division: Sylhet (Outside Dhaka)');
  assert.throws(() => deliveryAddress('House 1', 999));
});

test('an order waits only while it is new and unpaid', () => {
  const order = {
    status: 'placed', total: 620, payment_method: 'cash', payment_status: 'pending',
    advance_amount: 310, advance_paid_at: null,
  } as const;
  assert.equal(needsAdvance(order), true);
  assert.equal(needsAdvance({ ...order, advance_paid_at: '2026-12-28' }), false);
  assert.equal(awaitsApproval(order), false);
  assert.equal(awaitsApproval({ ...order, advance_paid_at: '2026-12-28' }), true);
  assert.equal(awaitsApproval({ ...order, status: 'confirmed', advance_paid_at: '2026-12-28' }), false);
  assert.equal(needsAdvance({ ...order, status: 'cancelled' }), false);
  assert.equal(needsAdvance({ ...order, payment_status: 'paid' }), false);
  assert.equal(needsAdvance({ ...order, advance_amount: undefined }), false);
  assert.equal(cashDue({ ...order, advance_paid_at: '2026-12-28' }), 310);
  assert.equal(cashDue({ ...order, advance_amount: undefined }), 620);
});
