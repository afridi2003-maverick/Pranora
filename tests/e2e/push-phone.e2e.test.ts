import test from 'node:test';
import assert from 'node:assert';
import { isPhone, sendToPhones } from '../../supabase/functions/send-push/expo.ts';
import { buildPhoneMessage, buildPushMessage } from '../../supabase/functions/send-push/message.ts';

const job = {
  notification_id: 'n1',
  locale: 'en',
  title: 'Booking confirmed',
  topic: 'booking',
  endpoint: 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]',
  ttl: 600,
};

test('a phone gets the title and a page without the language, a browser one with it', () => {
  const message = buildPhoneMessage(job);
  assert.strictEqual(message.title, 'Booking confirmed');
  assert.deepStrictEqual(message.data, { url: '/bookings' });
  assert.strictEqual(message.priority, 'default');
  assert.strictEqual(buildPhoneMessage({ ...job, topic: 'call_waiting' }).priority, 'high');
  assert.strictEqual(buildPhoneMessage({ ...job, topic: 'unknown', title: null }).data.url, '/notifications');
  assert.strictEqual(JSON.parse(buildPushMessage(job)).url, '/en/bookings');
});

test('phones and browsers are told apart by their address', () => {
  assert.strictEqual(isPhone(job.endpoint), true);
  assert.strictEqual(isPhone('https://fcm.googleapis.com/fcm/send/x'), false);
});

test('every ticket from Expo is matched to its phone', async () => {
  const messages = [1, 2, 3, 4].map(() => buildPhoneMessage(job));
  const answer = {
    data: [
      { status: 'ok', id: '1' },
      { status: 'error', details: { error: 'DeviceNotRegistered' } },
      { status: 'error', details: { error: 'MessageRateExceeded' } },
    ],
  };
  const fake = (async () => new Response(JSON.stringify(answer))) as typeof fetch;
  // The fourth has no ticket, so it must be tried again
  assert.deepStrictEqual(await sendToPhones(messages, undefined, 1000, fake), ['sent', 'gone', 'failed', 'failed']);

  const refused = (async () => new Response('', { status: 429 })) as typeof fetch;
  await assert.rejects(sendToPhones(messages, undefined, 1000, refused));
});
