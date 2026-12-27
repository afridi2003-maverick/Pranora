import test from 'node:test';
import assert from 'node:assert';
import { isPhone, sendToPhones } from '../../supabase/functions/send-push/expo.ts';
import { pushRoute } from '../../apps/mobile/lib/pushRoute.ts';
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

test('a waiting call opens its own room, and only with a real id', () => {
  const id = 'b2200000-0000-4000-8000-00000000000a';
  const call = { ...job, topic: 'call_waiting', consultation_id: id, booking_id: null };
  assert.strictEqual(buildPhoneMessage(call).data.url, `/calls/room?consult=${id}`);
  assert.strictEqual(JSON.parse(buildPushMessage(call)).url, `/en/calls/room?consult=${id}`);
  const visit = { ...call, consultation_id: null, booking_id: id };
  assert.strictEqual(buildPhoneMessage(visit).data.url, `/calls/room?booking=${id}`);
  assert.strictEqual(buildPhoneMessage({ ...call, consultation_id: `${id}&next=//x.com` }).data.url, '/bookings');
  assert.strictEqual(buildPhoneMessage({ ...call, topic: 'booking' }).data.url, '/bookings');
  // The same notice has its page at another address in the app
  const request = { ...job, topic: 'consult_requested' };
  assert.strictEqual(buildPhoneMessage(request).data.url, '/provider/online');
  assert.strictEqual(JSON.parse(buildPushMessage(request)).url, '/en/dashboard/doctor/online');
});

test('the app opens only its own screens from a push', () => {
  const id = 'b2200000-0000-4000-8000-00000000000a';
  for (const good of ['/bookings', '/provider/online', `/calls/room?consult=${id}`, `/calls/room?booking=${id}`]) {
    assert.strictEqual(pushRoute(good), good);
  }
  for (const bad of [
    undefined,
    null,
    7,
    '/admin/payouts',
    'https://example.com',
    '//example.com',
    'javascript:alert(1)',
    '/calls/room',
    '/calls/room?consult=1',
    `/calls/room?consult=${id}&x=1`,
    `/calls/room?consult=${id}\n`,
    `/calls/room?other=${id}`,
    `https://example.com/calls/room?consult=${id}`,
  ]) {
    assert.strictEqual(pushRoute(bad), '/notifications', String(bad));
  }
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
