/** The shop orders an admin sees. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { BASE_URL, PASSWORD, chooseRole, openPage } from './app.ts';

const order = {
  id: 'order-1',
  code: 'ORD-TEST-1',
  status: 'placed',
  total: 650,
  payment_method: 'cash',
  payment_status: 'pending',
  created_at: '2026-12-29T06:00:00Z',
  advance_amount: 0,
  advance_paid_at: null,
  shop: { name_bn: 'দোকান', name_en: 'Test Shop' },
  items: [{ quantity: 2, product: { name_bn: 'খাবার', name_en: 'Cat food' } }],
};

describe('Shop orders for an admin', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('the shop orders card opens the orders, not the content page', async () => {
    const page = await openPage(
      browser,
      '/en/login?next=/en/admin',
      { roles: [['admin', 'verified']] },
      1280
    );
    await page.route('**/api/admin/stats', (route) => route.fulfill({ json: { totalOrders: 1 } }));
    await page.route('**/api/admin/orders?*', (route) => {
      const wanted = new URL(route.request().url()).searchParams.get('status');
      const items = !wanted || wanted === order.status ? [order] : [];
      return route.fulfill({ json: { items, total: items.length } });
    });
    // Opens once the page has started; what is typed before that would be lost
    await chooseRole(page, '');
    await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/admin`);

    await page.locator('main a[href="/en/admin/orders"]', { hasText: '1' }).click();
    await page.waitForURL(`${BASE_URL}/en/admin/orders`);
    await page.getByText(order.code).waitFor();
    assert.equal(await page.getByText('Cat food × 2').count(), 1);
    assert.equal(await page.getByText('Test Shop').count(), 1);

    await page.getByRole('button', { name: 'Delivered' }).click();
    await page.getByText(order.code).waitFor({ state: 'detached' });
  });
});
