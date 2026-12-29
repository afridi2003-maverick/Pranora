import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toAdminOrder } from '../adminOrders.ts';

const row = {
  id: 'order-1',
  code: 'ORD-1',
  status: 'placed' as const,
  total: '650.00',
  payment_method: 'cash' as const,
  payment_status: 'pending' as const,
  created_at: '2026-12-29T00:00:00Z',
  owner_id: 'owner-1',
  phone: '+8801700000000',
  shipping_address: 'Road 0, Dhaka',
  guest_email: 'guest@example.test',
  notes: 'Ring twice',
  shop: { name_bn: 'দোকান', name_en: 'Shop', phone: '+8801700000001' },
  items: [{ quantity: 2, product: { name_bn: 'খাবার', name_en: 'Food' } }],
};

test('an admin gets no contact details of the customer', () => {
  const text = JSON.stringify(toAdminOrder(row));
  for (const secret of ['+88017', 'Road 0', 'guest@', 'Ring twice', 'owner-1']) {
    assert.ok(!text.includes(secret), secret);
  }
});

test('an order without the advance columns or a product still shows', () => {
  const order = toAdminOrder({ ...row, items: [{ quantity: 1, product: null }], shop: null });
  assert.equal(order.total, 650);
  assert.equal(order.advance_amount, 0);
  assert.equal(order.advance_paid_at, null);
  assert.equal(order.shop, null);
  assert.deepEqual(order.items, [{ quantity: 1, product: null }]);
});
