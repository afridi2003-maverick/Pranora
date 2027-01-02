import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildPayoutSentEmail } from '../authEmailText.ts';
import { sendPayoutEmail } from '../payoutEmail.ts';

const smtp = { host: 'mail.example.test', port: 465, user: 'x', pass: 'x', from: 'Pranora <x@example.test>' };
const ROW = {
  net_amount: 12500,
  payout_method: 'bkash',
  account_details: { accountNumber: '01700001234' },
  transaction_reference: 'TRX-1',
  provider: { name_bn: 'পরীক্ষার দোকান', name_en: 'Test Shop', owner_user_id: 'owner-1' },
};

/** Plays the database: one payout, and the account of its owner. */
function database(row: object | null, email: string | null) {
  const query = {
    select: () => query,
    eq: () => query,
    single: async () => (row ? { data: row, error: null } : { data: null, error: new Error('no rows') }),
  };
  const getUserById = mock.fn(async (_id: string) => ({ data: { user: { email } }, error: null }));
  const admin = { from: () => query, auth: { admin: { getUserById } } } as unknown as SupabaseClient;
  return { admin, getUserById };
}

describe('Email about a payout', () => {
  afterEach(() => mock.restoreAll());

  test('goes to the owner of the business, with the amount and the transaction', async () => {
    const send = mock.fn(async (_smtp: object, _mail: { to: string; subject: string; text: string }) => {});
    const { admin, getUserById } = database(ROW, 'owner@example.test');
    assert.equal(await sendPayoutEmail(admin, 'payout-1', 'sent', { smtp, send }), 'sent');
    assert.equal(getUserById.mock.calls[0]!.arguments[0], 'owner-1');
    assert.equal(send.mock.callCount(), 1);
    const mail = send.mock.calls[0]!.arguments[1];
    assert.equal(mail.to, 'owner@example.test');
    for (const part of ['৳12,500', 'Test Shop', 'পরীক্ষার দোকান', 'bKash', '…1234', 'TRX-1']) {
      assert.ok(mail.text.includes(part), part);
    }
  });

  test('says that the request was accepted, and not yet that the money was sent', async () => {
    const send = mock.fn(async (_smtp: object, _mail: { to: string; subject: string; text: string }) => {});
    const { admin } = database({ ...ROW, transaction_reference: null }, 'owner@example.test');
    assert.equal(await sendPayoutEmail(admin, 'payout-1', 'accepted', { smtp, send }), 'sent');
    const mail = send.mock.calls[0]!.arguments[1];
    assert.equal(mail.to, 'owner@example.test');
    assert.match(mail.subject, /accepted/);
    for (const part of ['৳12,500', 'Test Shop', 'bKash', '…1234']) assert.ok(mail.text.includes(part), part);
    assert.doesNotMatch(mail.text, /has been sent|Transaction:/);
  });

  test('never throws, and says why nothing was sent', async () => {
    mock.method(console, 'error', () => {});
    const send = mock.fn(async () => {
      throw new Error('mail server down');
    });
    assert.equal(await sendPayoutEmail(database(ROW, null).admin, 'p', 'sent', { smtp, send }), 'no_address');
    assert.equal(send.mock.callCount(), 0);
    assert.equal(await sendPayoutEmail(database(ROW, 'a@example.test').admin, 'p', 'sent', { smtp, send }), 'failed');
    assert.equal(await sendPayoutEmail(database(null, null).admin, 'p', 'sent', { smtp, send }), 'failed');
  });

  test('shows only the end of the account number, and no HTML from a name', () => {
    const mail = buildPayoutSentEmail({
      business: '<b>Shop</b>',
      amount: 500,
      method: 'bank_transfer',
      accountNumber: '205012345678',
      reference: 'R',
    });
    assert.doesNotMatch(mail.html + mail.text, /20501234/);
    assert.doesNotMatch(mail.html, /<b>/);
  });
});
