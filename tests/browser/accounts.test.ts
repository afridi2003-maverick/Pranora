/** The accounts page, and the menus of admins and super admins. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage } from './app.ts';

const SHOP = {
  id: 'shop-1',
  name_bn: 'পরীক্ষার দোকান',
  name_en: 'Test Shop',
  type: 'pet_shop',
  sold: 1000,
  online: 1000,
  cash: 0,
  fee: 50,
  paid_out: 200,
  balance: 750,
};

const CLINIC = {
  ...SHOP,
  id: 'clinic-1',
  name_en: 'Test Clinic',
  type: 'vet_clinic',
  sold: 1400,
  online: 0,
  cash: 1400,
  fee: 70,
  paid_out: 0,
  balance: -70,
};

const SALE = {
  id: 'sale-1',
  kind: 'order',
  code: 'PR-ORD-1',
  customer: 'Test Customer',
  happened_at: '2026-12-20T10:00:00Z',
  service_bn: null,
  service_en: null,
  items: [{ name_bn: 'খাবার', name_en: 'Test food', quantity: 2, unit_price: 720 }],
  delivery_fee: 60,
  order_total: 1500,
  amount: 1000,
  online: 1000,
  cash: 0,
  fee: 50,
};

async function openAs(browser: Browser, role: string, path: string, width = 1280): Promise<Page> {
  const page = await openPage(browser, `/en/login?next=${path}`, { roles: [[role, 'verified']] }, width);
  await page.route('**/api/admin/accounts?*', (route) => {
    const kind = new URL(route.request().url()).searchParams.get('kind');
    const accounts = kind === 'clinic' ? [CLINIC] : kind === 'shop' ? [SHOP] : [SHOP, CLINIC];
    return route.fulfill({
      json: { total: accounts.length, sold: 2400, fee: 120, balance: 750, receivable: 70, accounts },
    });
  });
  await page.route('**/api/admin/accounts/shop-1?*', (route) =>
    route.fulfill({ json: { total: 1, sales: [SALE] } })
  );
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}${path}`);
  return page;
}

const menuLinks = (page: Page) =>
  page.locator('nav a').evaluateAll((links) => links.map((a) => a.getAttribute('href')));

describe('Accounts of shops and clinics', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('shows what a shop sold and is owed, and narrows to clinics', async () => {
    const page = await openAs(browser, 'superadmin', '/en/admin/accounts');
    const row = page.getByRole('listitem').filter({ hasText: 'Test Shop' });
    await row.getByText('750').waitFor();
    assert.equal(await row.getByText('Received in cash').count(), 0, 'no cash for a shop');
    // The lines behind the total open and close
    assert.equal(await page.getByText('PR-ORD-1').count(), 0);
    await row.getByRole('button', { name: 'Details' }).click();
    await page.getByText('An order of ৳1,500, of which ৳1,000 came online.').waitFor();
    await page.getByText('PR-ORD-1').waitFor();
    await page.getByText('Test food × 2').waitFor();
    await row.getByRole('button', { name: 'Details' }).click();
    await page.getByText('PR-ORD-1').waitFor({ state: 'detached' });

    const links = await menuLinks(page);
    assert.ok(links.includes('/en/admin/accounts'));
    assert.ok(links.includes('/en/admin/payouts'));
    assert.ok(links.includes('/en/admin/voice-trial'));
    for (const page of ['', '/orders', '/refunds', '/moderation', '/content']) {
      assert.ok(!links.includes(`/en/admin${page}`), `/admin${page} left the menu`);
    }
    await page.getByRole('button', { name: 'Clinics' }).click();
    await page.getByText('Test Shop').waitFor({ state: 'detached' });
    // Only cash came in, so the clinic owes the commission
    const clinic = page.getByRole('listitem').filter({ hasText: 'Test Clinic' });
    await clinic.getByText('Owed to us').waitFor();
    await clinic.getByText('Received in cash').waitFor();
  });

  test('an admin has the same menu, without the platform settings', async () => {
    const page = await openAs(browser, 'admin', '/en/admin/accounts');
    await page.getByRole('listitem').filter({ hasText: 'Test Shop' }).getByText('750').waitFor();
    const links = await menuLinks(page);
    for (const page of ['', '/accounts', '/payouts', '/users', '/voice-trial']) {
      assert.ok(links.includes(`/en/admin${page}`), `/admin${page} is in the menu`);
    }
    for (const page of ['/orders', '/refunds', '/moderation', '/content']) {
      assert.ok(!links.includes(`/en/admin${page}`), `/admin${page} left the menu`);
    }
    assert.ok(!links.some((link) => link?.startsWith('/en/superadmin')), 'no platform settings');
    // They still open from the overview
    await page.route('**/api/admin/stats', (route) => route.fulfill({ json: {} }));
    await page.goto('/en/admin');
    for (const name of ['orders', 'refunds', 'moderation']) {
      await page.locator(`main a[href="/en/admin/${name}"]`).first().waitFor();
    }
  });

  test('fits a small phone, details open', async () => {
    const page = await openAs(browser, 'superadmin', '/en/admin/accounts', 360);
    await page.getByRole('button', { name: 'Details' }).first().click();
    await page.getByText('PR-ORD-1').waitFor();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.ok(extra <= 0, `${extra}px too wide`);
  });
});
