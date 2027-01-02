/** The admin dashboard is the super admin's, without the platform settings and without making admins. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage } from './app.ts';

const OVERVIEW = {
  users: 12,
  users_restricted: 1,
  users_by_role: { owner: 5, vet: 2, admin: 3, superadmin: 1 },
  bookings: 8,
  bookings_month: 4,
  orders: 9,
  orders_month: 6,
  revenue: 14500,
  revenue_month: 2500,
  refunded: 300,
};

async function openAs(browser: Browser, role: 'admin' | 'superadmin'): Promise<Page> {
  const page = await openPage(
    browser,
    `/en/login?next=/en/${role}`,
    { roles: [[role, 'verified']] },
    1280
  );
  await page.route('**/api/superadmin/overview', (route) => route.fulfill({ json: OVERVIEW }));
  await page.route('**/api/superadmin/admins', (route) => route.fulfill({ json: { admins: [] } }));
  await page.route('**/api/superadmin/audit?*', (route) =>
    route.fulfill({ json: { logs: [], total: 0 } })
  );
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}/en/${role}`);
  return page;
}

describe('The admin dashboard', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('shows an admin the same figures as a super admin', async () => {
    const seen: string[] = [];
    for (const role of ['superadmin', 'admin'] as const) {
      const page = await openAs(browser, role);
      await page.getByRole('main').getByText('14,500').waitFor();
      const sections = await page.locator('main section').allInnerTexts();
      assert.ok(sections.length >= 3);
      seen.push(sections.join('\n'));
      // Only a super admin gets from here to the admins
      const links = await page.locator('main a[href="/en/superadmin/admins"]').count();
      assert.equal(links, role === 'superadmin' ? 2 : 0, role);
    }
    assert.equal(seen[1], seen[0]);
  });

  test('has the same menu, short of admins and platform settings', async () => {
    const menus: string[][] = [];
    for (const role of ['superadmin', 'admin'] as const) {
      const page = await openAs(browser, role);
      const menu = page.locator('nav:has(a[href="/en/onboarding/roles"])').first();
      await menu.waitFor();
      const links = await menu.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
      menus.push(links.map((href) => href.replace('/en/superadmin', '/en/admin')));
    }
    const [superMenu, adminMenu] = menus as [string[], string[]];
    const missing = superMenu.filter((href) => !adminMenu.includes(href));
    assert.deepEqual(missing.sort(), ['/en/admin/admins', '/en/admin/settings']);
    assert.deepEqual(adminMenu.filter((href) => !superMenu.includes(href)), []);
  });

  test('opens the audit log, but not the admins or the settings', async () => {
    const page = await openAs(browser, 'admin');
    await page.goto('/en/admin/audit');
    await page.getByLabel('From').waitFor();
    for (const path of ['admins', 'settings']) {
      await page.goto(`/en/superadmin/${path}`);
      await page.waitForLoadState('networkidle');
      assert.equal(await page.getByRole('button', { name: /save|add/i }).count(), 0, path);
    }
  });
});
