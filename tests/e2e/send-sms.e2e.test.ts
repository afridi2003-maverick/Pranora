import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { gatewayRefused, isSignedHook } from '../../supabase/functions/send-sms/hook.ts';

const key = crypto.randomBytes(24).toString('base64');
const secret = `v1,whsec_${key}`;
const now = 1_800_000_000;
const body = JSON.stringify({ user: { phone: '8801700000001' }, sms: { otp: '123456' } });

function signed(timestamp: number | string = now, raw = body, withKey = key) {
  const mac = crypto.createHmac('sha256', Buffer.from(withKey, 'base64')).update(`msg_1.${timestamp}.${raw}`);
  return new Headers({
    'webhook-id': 'msg_1',
    'webhook-timestamp': String(timestamp),
    'webhook-signature': `v1,${mac.digest('base64')}`,
  });
}

test('SMS hook: accepts a request signed by Supabase Auth', async () => {
  assert.equal(await isSignedHook(signed(), body, secret, now), true);
  const other = `v1,whsec_${crypto.randomBytes(24).toString('base64')}`;
  assert.equal(await isSignedHook(signed(), body, `${other}|${secret}`, now), true, 'second secret');
});

test('SMS hook: refuses changed, old, unsigned and wrongly signed requests', async () => {
  assert.equal(await isSignedHook(signed(), body.replace('01700', '01800'), secret, now), false);
  assert.equal(await isSignedHook(signed(now - 600), body, secret, now), false);
  assert.equal(await isSignedHook(signed('soon'), body, secret, now), false);
  assert.equal(await isSignedHook(new Headers(), body, secret, now), false);
  assert.equal(await isSignedHook(signed(), body, undefined, now), false);
  const wrongKey = crypto.randomBytes(24).toString('base64');
  assert.equal(await isSignedHook(signed(now, body, wrongKey), body, secret, now), false);
});

test('SMS gateway: a refusal in a 200 answer counts as not sent', () => {
  assert.equal(gatewayRefused({ status: 'FAILED' }), true);
  assert.equal(gatewayRefused({ status: 'SUCCESS' }), false);
  assert.equal(gatewayRefused(null), false);
});
