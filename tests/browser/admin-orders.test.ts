/** Where the totals on the admin dashboard lead. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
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

/** The admin dashboard, signed in, with invented totals. */
async function openAdmin(browser: Browser): Promise<Page> {
  const page = await openPage(
    browser,
    '/en/login?next=/en/admin',
    { roles: [['admin', 'verified']] },
    1280
  );
  await page.route('**/api/admin/stats', (route) =>
    route.fulfill({ json: { totalOrders: 1, openRescues: 2, totalPets: 3, totalBookings: 4 } })
  );
  // Opens once the page has started; what is typed before that would be lost
  await chooseRole(page, '');
  await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
  await page.locator('#login-password').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}/en/admin`);
  return page;
}

describe('Totals on the admin dashboard', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('the shop orders card opens the orders, not the content page', async () => {
    const page = await openAdmin(browser);
    await page.route('**/api/admin/orders?*', (route) => {
      const wanted = new URL(route.request().url()).searchParams.get('status');
      const items = !wanted || wanted === order.status ? [order] : [];
      return route.fulfill({ json: { items, total: items.length } });
    });

    await page.locator('main a[href="/en/admin/orders"]', { hasText: '1' }).click();
    await page.waitForURL(`${BASE_URL}/en/admin/orders`);
    await page.getByText(order.code).waitFor();
    assert.equal(await page.getByText('Cat food × 2').count(), 1);
    assert.equal(await page.getByText('Test Shop').count(), 1);

    await page.getByRole('button', { name: 'Delivered' }).click();
    await page.getByText(order.code).waitFor({ state: 'detached' });
  });

  test('open rescues opens the rescue reports', async () => {
    const page = await openAdmin(browser);
    await page.route('**/api/admin/content?*', (route) => {
      const type = new URL(route.request().url()).searchParams.get('type');
      const items = [{ id: 'case-1', status: 'submitted', description: `List of ${type}` }];
      return route.fulfill({ json: { items, total: 1 } });
    });
    await page.getByRole('link', { name: 'Open rescues' }).click();
    await page.getByText('List of rescue').waitFor();
  });

  test('pets and bookings have no list, so they are not links', async () => {
    const page = await openAdmin(browser);
    const main = page.getByRole('main');
    for (const label of ['Pets', 'Bookings']) {
      await main.getByText(label, { exact: true }).waitFor();
      assert.equal(await main.getByRole('link', { name: label }).count(), 0, label);
    }
  });
});
