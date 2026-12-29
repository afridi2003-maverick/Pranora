/** Where the totals on the admin dashboard lead. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage } from './app.ts';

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
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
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

  test('shop orders opens the orders, not the content page', async () => {
    const page = await openAdmin(browser);
    await page.getByRole('main').getByRole('link', { name: 'Shop orders' }).click();
    await page.waitForURL(`${BASE_URL}/en/admin/orders`);
    await page.getByRole('heading', { level: 1, name: 'Shop orders' }).waitFor();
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
