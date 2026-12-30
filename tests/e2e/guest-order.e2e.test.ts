import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUEST_ORDER_MESSAGES, guestOrderCode } from '../../packages/api/src/shop/guestOrder.ts';
import bn from '../../packages/i18n/locales/bn/services.json' with { type: 'json' };

test('what the database refuses becomes a code', () => {
  assert.equal(guestOrderCode({ message: 'Insufficient stock for product x (available: 1, requested: 2)' }), 'out_of_stock');
  assert.equal(guestOrderCode({ message: 'Product x is not available from this provider' }), 'out_of_stock');
  assert.equal(guestOrderCode({ message: 'This shop is not taking orders right now' }), 'shop_closed');
  assert.equal(guestOrderCode({ message: 'At most 10 of one product without an account' }), 'too_many_items');
  assert.equal(guestOrderCode({ message: 'Too many open orders for this number' }), 'too_many_orders');
  assert.equal(guestOrderCode({ code: 'PGRST202', message: 'Could not find the function' }), 'unavailable');
  assert.equal(guestOrderCode({}), 'failed');
});

test('every code has a message', () => {
  for (const key of Object.values(GUEST_ORDER_MESSAGES)) {
    const text = key.split(/[:.]/).slice(1).reduce<unknown>((at, part) => (at as Record<string, unknown>)?.[part], bn);
    assert.equal(typeof text, 'string', key);
  }
});
