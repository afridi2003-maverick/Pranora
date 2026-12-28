/** The service links in the header of the dashboards. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, PASSWORD, openPage, type Person } from './app.ts';

const SERVICES = ['clinics', 'services', 'shop', 'adoption', 'map?service=shelter', 'rescue/report'];

async function openDashboard(
  browser: Browser,
  locale: 'bn' | 'en',
  home: string,
  person: Person,
  width: number
): Promise<Page> {
  const page = await openPage(browser, `/${locale}/login`, person, width);
  // Opens once the page has started; what is typed before that would be lost
  await page.locator('#login-role').selectOption('');
  // A new address each time, because one address may only try a few times a minute
  await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
  await page.locator('#login-password').fill(PASSWORD);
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
    const parts = [...document.querySelectorAll('header > div:first-of-type > *')]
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
    test(`${locale} ${home} shows the services`, async () => {
      const page = await openDashboard(browser, locale, home, person, 1280);
      assert.deepEqual(await visibleLinks(page), SERVICES.map((path) => `/${locale}/${path}`));
      assert.equal(await overflow(page), false);
      await page.locator('header nav a').first().click();
      await page.waitForURL(`${BASE_URL}/${locale}/clinics`);
    });
  }

  test('the shelter link shows shelters, also when the map is open already', async () => {
    for (const locale of ['bn', 'en'] as const) {
      const page = await openDashboard(browser, locale, 'dashboard/consumer', {}, 1280);
      const shelters = page.locator(`header nav a[href="/${locale}/map?service=shelter"]`);
      const layers = page.locator('[role=group] button');
      await shelters.click();
      await page.waitForURL(`**/${locale}/map?service=shelter`);
      assert.equal(await overflow(page), false);
      await layers.filter({ hasText: locale === 'bn' ? 'পেট শপ' : 'Pet shops' }).click();
      await page.waitForURL(`**/${locale}/map?service=shop`);
      await shelters.click();
      await page.waitForURL(`**/${locale}/map?service=shelter`);
    }
  });

  test('a phone and a tablet have them behind the menu button', async () => {
    for (const width of [360, 820]) {
      const page = await openDashboard(browser, 'bn', 'dashboard/consumer', {}, width);
      assert.deepEqual(await visibleLinks(page), []);
      await page.locator('header button[aria-expanded]').click();
      const links = await visibleLinks(page);
      for (const path of SERVICES) assert.ok(links.includes(`/bn/${path}`), `${path} at ${width}`);
      assert.equal(await overflow(page), false);
    }
  });

  test('admin pages stay without them', async () => {
    const page = await openDashboard(browser, 'en', 'admin', { roles: [['admin', 'verified']] }, 1280);
    assert.deepEqual(await visibleLinks(page), []);
  });
});
