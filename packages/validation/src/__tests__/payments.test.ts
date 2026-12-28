import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  initPaymentSessionSchema,
  processPayoutSchema,
  processRefundSchema,
  requestPayoutSchema,
  requestRefundSchema,
} from '../payments.ts';

const ID = '11111111-1111-4111-8111-111111111111';

describe('Payment forms', () => {
  test('a payment needs an amount above zero', () => {
    const payment = { bookingId: ID, method: 'cash', customerName: 'Test Person', customerPhone: '01700000000' };
    assert.equal(initPaymentSessionSchema.safeParse({ ...payment, amount: 600 }).success, true);
    for (const amount of [0, -600, NaN, '600']) {
      assert.equal(initPaymentSessionSchema.safeParse({ ...payment, amount }).success, false, String(amount));
    }
  });

  test('a refund needs a reason and cannot be zero or negative', () => {
    const refund = { paymentId: ID, reason: 'The vet did not come' };
    assert.equal(requestRefundSchema.safeParse(refund).success, true);
    for (const change of [{ amount: 0 }, { amount: -1 }, { reason: 'no' }, { paymentId: '1' }]) {
      assert.equal(requestRefundSchema.safeParse({ ...refund, ...change }).success, false, JSON.stringify(change));
    }
  });

  test('a withdrawal is at least 500 BDT and names an account', () => {
    const payout = { providerId: ID, amount: 500, method: 'bkash', accountDetails: { accountNumber: '01700000000' } };
    assert.equal(requestPayoutSchema.safeParse(payout).success, true);
    for (const change of [{ amount: 499.99 }, { amount: -500 }, { method: 'cash' }, { accountDetails: {} }]) {
      assert.equal(requestPayoutSchema.safeParse({ ...payout, ...change }).success, false, JSON.stringify(change));
    }
  });

  test('admins can only choose the known answers', () => {
    assert.equal(processRefundSchema.safeParse({ paymentId: ID, action: 'requested' }).success, false);
    assert.equal(processPayoutSchema.safeParse({ payoutId: ID, action: 'pending' }).success, false);
    assert.equal(processPayoutSchema.safeParse({ payoutId: ID, action: 'completed' }).success, true);
  });
});
