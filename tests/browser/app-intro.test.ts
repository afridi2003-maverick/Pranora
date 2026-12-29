/** The installed website opens with the loading screen of the mobile app; a browser tab does not. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { openPage } from './app.ts';

/** Opens the address the way the icon on the home screen does: installed, in a new window. */
async function openInstalled(browser: Browser, address: string): Promise<Page> {
  const tab = await openPage(browser, '/bn/login');
  await tab.context().addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
  });
  const page = await tab.context().newPage();
  await page.goto(address, { waitUntil: 'commit' });
  return page;
}

const isMarked = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-intro'));

describe('Loading screen of the installed app', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  for (const address of ['/', '/bn', '/en']) {
    test(`shows on ${address}, goes away by itself and does not come back`, async () => {
      const page = await openInstalled(browser, address);
      const intro = page.locator('#app-intro');
      await intro.waitFor({ state: 'visible' });
      await intro.waitFor({ state: 'hidden' });
      await page.reload();
      await page.locator('h1').first().waitFor();
      assert.equal(await isMarked(page), false);
    });
  }

  test('a tap skips it', async () => {
    const page = await openInstalled(browser, '/bn');
    await page.locator('#app-intro').click({ force: true });
    assert.equal(await isMarked(page), false);
    assert.equal(await page.locator('#app-intro').isVisible(), false);
  });

  test('a link to another page opens without it', async () => {
    const page = await openInstalled(browser, '/bn/shop');
    await page.locator('h1').first().waitFor();
    assert.equal(await isMarked(page), false);
  });

  test('a browser tab never shows it', async () => {
    const page = await openPage(browser, '/bn');
    await page.locator('h1').first().waitFor();
    assert.equal(await isMarked(page), false);
    assert.equal(await page.locator('#app-intro').isVisible(), false);
  });
});
