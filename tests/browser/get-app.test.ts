/** The app download card above the footer of the landing page. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { SUPABASE_URL, openPage } from './app.ts';

const APK = 'https://downloads.example.test/pranora.apk';
const release = {
  id: 'default',
  status: 'public',
  version_label: 'v1.0.0',
  android_url: null,
  ios_url: null,
  apk_url: APK,
  release_note_en: 'First release',
  release_note_bn: 'প্রথম রিলিজ',
};

describe('App download on the landing page', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  async function openHome(config: object, width: number, phone?: string) {
    const page = await openPage(browser, '/en/terms', {}, width);
    // The built-in APK has a last day
    await page.clock.setFixedTime(new Date('2027-01-01T00:00:00Z'));
    if (phone) {
      await page.addInitScript(
        (agent) => Object.defineProperty(navigator, 'userAgent', { get: () => agent }),
        phone
      );
    }
    await page.route(`${SUPABASE_URL}/rest/v1/app_release_config*`, (route) =>
      route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: config })
    );
    await page.goto('/en');
    return page;
  }

  test('a published APK can be downloaded from the card, right above the footer', async () => {
    for (const width of [360, 768, 1440]) {
      const page = await openHome(release, width);
      const card = page.locator('section[aria-labelledby="get-app-title"]');
      const link = card.getByRole('link', { name: 'Download the APK' });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), APK);
      assert.equal(await page.locator('h1').count(), 1);
      const [cardBox, footerBox] = [await card.boundingBox(), await page.locator('footer').last().boundingBox()];
      assert.ok(cardBox && footerBox && cardBox.y + cardBox.height <= footerBox.y + 1);
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      assert.ok(extra <= 0, `sideways scroll at ${width}`);
      if (process.env.SHOTS) {
        await card.scrollIntoViewIfNeeded();
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${process.env.SHOTS}/get-app-${width}.png` });
      }
      await page.context().close();
    }
  });

  test('before any link is saved, Android gets the built-in APK and no website button', async () => {
    const page = await openHome({ ...release, status: 'in_progress', apk_url: null }, 360, 'Linux; Android 14');
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    const link = card.getByRole('link', { name: 'Download the APK' });
    await link.waitFor();
    assert.match((await link.getAttribute('href')) ?? '', /^https:\/\/expo\.dev\/artifacts\/eas\/.+\.apk$/);
    assert.equal(await card.getByRole('button', { name: /Install on this/ }).count(), 0);
    if (process.env.SHOTS) {
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.SHOTS}/get-app-android.png` });
    }
    await page.context().close();
  });

  test('an iPhone gets the website button instead of the APK', async () => {
    const page = await openHome({ ...release, apk_url: null }, 360, 'iPhone');
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    await card.getByRole('button', { name: 'Install on this phone' }).waitFor();
    assert.equal(await card.getByRole('link', { name: 'Download the APK' }).count(), 0);
    await page.context().close();
  });

  test('the note of the super admin is on the card, published or not', async () => {
    for (const status of ['in_progress', 'public']) {
      const page = await openHome({ ...release, status, release_note_en: 'New calls and chat' }, 1280);
      await page.locator('section[aria-labelledby="get-app-title"]').getByText('New calls and chat').waitFor();
      await page.context().close();
    }
  });

  test('a note nobody wrote gives way to the text of the website', async () => {
    const note = 'Pranora mobile app for iOS and Android is currently in active beta testing.';
    const page = await openHome(
      { ...release, status: 'in_progress', apk_url: null, release_note_en: note },
      1280
    );
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    await card.getByText('Download the Android app here for free.').waitFor();
    assert.equal(await card.getByText(note).count(), 0);
    await page.context().close();
  });

  test('an unpublished APK is not offered', async () => {
    const page = await openHome({ ...release, status: 'in_progress' }, 360, 'Linux; Android 14');
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    await card.getByRole('button', { name: 'Install on this phone' }).waitFor();
    assert.equal(await card.getByRole('link', { name: 'Download the APK' }).count(), 0);
    await page.context().close();
  });

  test('a computer gets the APK, or is sent to the phone, but never an install button', async () => {
    for (const status of ['public', 'in_progress']) {
      const page = await openHome({ ...release, status }, 1280);
      const card = page.locator('section[aria-labelledby="get-app-title"]');
      await (status === 'public'
        ? card.getByRole('link', { name: 'Download the APK' })
        : card.getByText("open this page in the phone's browser")
      ).waitFor();
      assert.equal(await card.getByRole('button').count(), 0);
      await page.context().close();
    }
  });
});
