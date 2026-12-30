import test from 'node:test';
import assert from 'node:assert';
import { isPublicPath } from '../access.ts';

test('home, the shop, sign-in and legal pages are open to everyone', () => {
  for (const path of ['/', '/bn', '/en/', '/bn/login', '/signup', '/en/reset-password', '/privacy', '/bn/terms', '/?section=services', '/en/shop', '/shop?provider=1', '/bn/shop/track', '/bn/get-app']) {
    assert.equal(isPublicPath(path), true, path);
  }
});

test('every other service needs an account', () => {
  for (const path of [
    '/services', '/bn/services/livestock', '/en/shop/orders', '/bn/clinics/1', '/map', '/adoption', '/assistant',
    '/emergency', '/rescue/report', '/tips', '/pets', '/bn/dashboard', '/loginx', '/login/extra', '/bnx',
  ]) {
    assert.equal(isPublicPath(path), false, path);
  }
});
