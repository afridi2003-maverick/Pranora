import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBookingConfirmationEmailText,
  buildOrderReceiptEmailText,
  sendTransactionalTemplateEmail,
} from '../email.ts';

test('Email Notifications: builds localized booking and shop receipt previews', () => {
  const bookingEn = buildBookingConfirmationEmailText({
    bookingCode: 'BK-2026-101',
    startsAt: '2026-12-22 10:00',
    locale: 'en',
  });
  assert.match(bookingEn.subject, /BK-2026-101/);
  assert.match(bookingEn.text, /2026-12-22 10:00/);

  const orderBn = buildOrderReceiptEmailText({
    orderCode: 'ORD-2026-8842',
    total: 1450,
    locale: 'bn',
  });
  assert.match(orderBn.subject, /ORD-2026-8842/);
  assert.match(orderBn.text, /1450/);
});

test('Email Notifications: invokes send-email Edge Function with send_template action', async () => {
  const calls: Array<{ fn: string; body: unknown }> = [];
  const mockClient = {
    functions: {
      invoke: async (fn: string, opts: { body: unknown }) => {
        calls.push({ fn, body: opts.body });
        return { data: { success: true, delivery: 'gmail_smtp' }, error: null };
      },
    },
  } as unknown as Parameters<typeof sendTransactionalTemplateEmail>[0];

  const res = await sendTransactionalTemplateEmail(mockClient, {
    email: 'Owner@Pranora.com.bd',
    templateKey: 'welcome',
    locale: 'en',
    templateData: { name: 'Afridi' },
  });

  assert.equal(res.success, true);
  assert.equal(res.delivery, 'gmail_smtp');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, 'send-email');
});
