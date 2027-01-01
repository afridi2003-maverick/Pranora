/** Signed-in people have no site links in the header; the pet owner has them in the sidebar. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage, type Person } from './app.ts';

const SERVICES = ['clinics', 'shop', 'adoption', 'map?service=shelter', 'rescue/report'];

async function openDashboard(
  browser: Browser,
  locale: 'bn' | 'en',
  home: string,
  person: Person,
  width: number
): Promise<Page> {
  const page = await openPage(browser, `/${locale}/login`, person, width);
  // A new address each time, because one address may only try a few times a minute
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}/${locale}/${home}`);
  await page.locator('h1').first().waitFor();
  return page;
}

const visibleLinks = (page: Page) =>
  page
    .locator('header nav a:visible')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));

const overflow = (page: Page) =>
  page.evaluate(() => {
    // The first header is the site's own; a page such as the AI chat can have another
    const parts = [...document.querySelector('header > div:first-of-type')!.children]
      .map((part) => part.getBoundingClientRect())
      .filter((box) => box.width > 0);
    const overlaps = parts.some((box, i) => i > 0 && box.left < parts[i - 1]!.right - 1);
    return overlaps || document.documentElement.scrollWidth > window.innerWidth;
  });

describe('Header', { concurrency: 3 }, () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  for (const [locale, home, person] of [
    ['bn', 'dashboard/consumer', {}],
    ['en', 'dashboard/consumer', {}],
    ['en', 'dashboard/doctor', { roles: [['vet', 'verified']] }],
    ['bn', 'dashboard/rescuer', { roles: [['rescuer', 'verified']] }],
    ['en', 'dashboard/vendor', { roles: [['provider', 'verified']], businesses: ['pet_shop'] }],
    ['bn', 'provider/dashboard', { roles: [['provider', 'verified']], businesses: ['groomer'] }],
    ['en', 'shelter/dashboard', { roles: [['shelter', 'verified']] }],
  ] as Array<['bn' | 'en', string, Person]>) {
    test(`${locale} ${home} has no site links in the header`, async () => {
      const page = await openDashboard(browser, locale, home, person, 1280);
      assert.deepEqual(await visibleLinks(page), []);
      assert.equal(await page.locator('header button[aria-expanded]').isVisible(), false);
      assert.equal(await page.locator(`header a[href="/${locale}/dashboard"]`).isVisible(), true);
      assert.equal(await overflow(page), false);
      const inSidebar = await page.locator(`nav a[href="/${locale}/map?service=shelter"]`).count();
      assert.equal(inSidebar, home === 'dashboard/consumer' ? 1 : 0);
    });
  }

  test('the owner goes from service to service in the sidebar', async () => {
    const page = await openDashboard(browser, 'bn', 'dashboard/consumer', {}, 1280);
    for (const path of [...SERVICES, 'online-consult']) {
      await page.locator(`nav a[href="/bn/${path}"]`).click();
      await page.waitForURL(`${BASE_URL}/bn/${path}`);
      await page.locator(`nav a[aria-current=page][href="/bn/${path}"]`).waitFor();
      await page.locator('h1').first().waitFor();
      assert.deepEqual(await visibleLinks(page), [], path);
      assert.equal(await page.locator('nav a[aria-current=page]').count(), 1, path);
      assert.equal(await page.locator('main').count(), 1, path);
      assert.equal(await overflow(page), false, path);
    }
  });

  test('the pages below a service keep the sidebar too', async () => {
    const page = await openDashboard(browser, 'en', 'dashboard/consumer', {}, 1280);
    for (const [path, item] of [
      ['adoption/create', 'adoption'],
      ['clinics/suggest', 'clinics'],
    ]) {
      await page.goto(`/en/${path}`);
      await page.locator(`nav a[aria-current=page][href="/en/${item}"]`).waitFor();
      assert.deepEqual(await visibleLinks(page), [], path);
    }
  });

  test('the list of services is not in the sidebar, but its pages keep it', async () => {
    const page = await openDashboard(browser, 'en', 'dashboard/consumer', {}, 1280);
    await page.goto('/en/services/boarding');
    await page.locator('nav a[href="/en/clinics"]').waitFor();
    assert.equal(await page.locator('nav a[href="/en/services"]').count(), 0);
  });

  test('a doctor has only the doctor dashboard, and its menu beside notifications', async () => {
    const doctor: Person = { roles: [['vet', 'verified']] };
    const page = await openDashboard(browser, 'en', 'dashboard/doctor', doctor, 1280);
    await page.goto('/en/clinics');
    await page.locator('h1').first().waitFor();
    assert.deepEqual(await visibleLinks(page), []);
    assert.equal(await page.locator('nav a[href="/en/vaccination"]').count(), 0);

    await page.goto('/en/dashboard/consumer');
    await page.waitForURL(`${BASE_URL}/en/dashboard/doctor`);
    assert.equal(await page.getByLabel('Switch dashboard').count(), 0);

    await page.goto('/en/notifications');
    await page.locator('nav a[href="/en/dashboard/doctor/online"]').waitFor();
    assert.equal(await page.locator('nav a[href="/en/vaccination"]').count(), 0);
    assert.equal(await page.locator('main').count(), 1);
  });

  test('the pages beside a dashboard have none either', async () => {
    const page = await openDashboard(browser, 'bn', 'dashboard/consumer', {}, 1280);
    for (const path of ['tips', 'assistant', 'emergency', 'calls/history', 'verify-email']) {
      await page.goto(`/bn/${path}`);
      await page.locator('header a[href="/bn/dashboard"]').waitFor();
      assert.deepEqual(await visibleLinks(page), [], path);
      assert.equal(await overflow(page), false, path);
    }
  });

  test('a visitor sees the shop without the owner menu', async () => {
    const page = await openPage(browser, '/en/shop', {}, 1280);
    await page.locator('header nav a:visible').first().waitFor();
    assert.equal(await page.locator('nav a[href="/en/vaccination"]').count(), 0);
  });

  test('only the page itself is marked in the sidebar', async () => {
    const page = await openDashboard(browser, 'en', 'dashboard/consumer', {}, 1280);
    for (const path of ['online-consult', 'shop/orders', 'adoption/applications']) {
      await page.goto(`/en/${path}`);
      const marked = page.locator('nav a[aria-current=page]');
      await marked.waitFor();
      assert.equal(await marked.getAttribute('href'), `/en/${path}`);
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.locator('main').count(), 1);
    }
  });

  test('a phone has only the Dashboard link behind the header menu button', async () => {
    const page = await openDashboard(browser, 'bn', 'dashboard/consumer', {}, 360);
    assert.deepEqual(await visibleLinks(page), []);
    await page.locator('header button[aria-expanded]').click();
    assert.deepEqual(await visibleLinks(page), ['/bn/dashboard']);
    assert.equal(await overflow(page), false);
  });

  test('Emergency Help at the foot of the home page leads a visitor to the first aid', async () => {
    const page = await openPage(browser, '/en', {}, 360);
    await page.locator('footer').getByRole('link', { name: 'Emergency Help' }).click();
    await page.waitForURL('**/en#emergency-info');
    await page.waitForFunction(() => {
      const top = document.querySelector('#emergency-info')!.getBoundingClientRect().top;
      return top >= 0 && top < window.innerHeight / 2;
    });
  });

  test('the footer gives a visitor only links that open without an account', async () => {
    const page = await openPage(browser, '/en', {}, 360);
    const links = page.locator('footer ul a');
    assert.deepEqual(await links.evaluateAll((all) => all.map((link) => link.getAttribute('href'))), [
      '/en',
      '/en/get-app',
      '/en#all-services',
      '/en/shop',
      '/en#emergency-info',
      '/en#faq',
    ]);
    assert.equal(await overflow(page), false);
  });

  test('admin pages stay without them', async () => {
    const page = await openDashboard(browser, 'en', 'admin', { roles: [['admin', 'verified']] }, 1280);
    assert.deepEqual(await visibleLinks(page), []);
  });
});
