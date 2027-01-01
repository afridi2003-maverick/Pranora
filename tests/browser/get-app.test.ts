/** The app download card above the footer of the landing page. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { PASSWORD, SUPABASE_URL, openPage, session } from './app.ts';

const APK = 'https://downloads.example.test/pranora.apk';
const release = {
  id: 'default',
  status: 'public',
  android_on: false,
  ios_on: false,
  apk_on: true,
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

  test('before the database has switches, Android gets the current APK and no website button', async () => {
    const page = await openHome({ ...release, status: 'in_progress', apk_url: null, apk_on: undefined }, 360, 'Linux; Android 14');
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
    const page = await openHome(release, 360, 'iPhone');
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    await card.getByRole('button', { name: 'Install on this phone' }).waitFor();
    assert.equal(await card.getByRole('link', { name: 'Download the APK' }).count(), 0);
    await page.context().close();
  });

  test('the note of the super admin is on the card', async () => {
    const page = await openHome({ ...release, release_note_en: 'New calls and chat' }, 1280);
    await page.locator('section[aria-labelledby="get-app-title"]').getByText('New calls and chat').waitFor();
    await page.context().close();
  });

  test('a note nobody wrote gives way to the text of the website', async () => {
    const note = 'Pranora mobile app for iOS and Android is currently in active beta testing.';
    const page = await openHome(
      { ...release, release_note_en: note },
      1280
    );
    const card = page.locator('section[aria-labelledby="get-app-title"]');
    await card.getByText('Download the Android app here for free.').waitFor();
    assert.equal(await card.getByText(note).count(), 0);
    await page.context().close();
  });

  test('each download follows its own switch', async () => {
    const all = { ...release, android_url: 'https://play.example.test/app', ios_url: 'https://ios.example.test/app' };
    const names = { android_on: 'Get it on Google Play', ios_on: 'Download on the App Store', apk_on: 'Download the APK' };
    for (const on of Object.keys(names) as (keyof typeof names)[]) {
      const page = await openHome({ ...all, android_on: false, ios_on: false, apk_on: false, [on]: true }, 1280);
      const card = page.locator('section[aria-labelledby="get-app-title"]');
      await card.getByRole('link', { name: names[on] }).waitFor();
      assert.equal(await card.getByRole('link').count(), 1, on);
      await page.context().close();
    }
  });

  test('with everything off the card is gone from the landing page', async () => {
    const page = await openHome({ ...release, apk_on: false }, 1280);
    await page.locator('section[aria-labelledby="get-app-title"]').waitFor({ state: 'detached' });
    await page.locator('footer').last().waitFor();
    await page.context().close();
  });

  test('a super admin switches each download on and off, with the link kept', async () => {
    const page = await openPage(browser, '/en/staff-login', { roles: [['superadmin', 'verified']] }, 360);
    const saved: Record<string, unknown>[] = [];
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await page.route(`${SUPABASE_URL}/rest/v1/app_release_config*`, (route) => route.fulfill({ headers, json: release }));
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/update_app_release_config`, (route) => {
      if (route.request().method() === 'POST') saved.push(route.request().postDataJSON());
      return route.fulfill({ headers, json: release });
    });
    // A refused request would sign the invented admin out
    await page.route(/\/api\/(super)?admin\//, (route) => route.fulfill({ status: 503, json: {} }));
    await page.locator('input[type=email]').fill(session.user.email);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL((url) => !url.pathname.includes('staff-login'));
    await page.goto('/en/superadmin/app-release');
    const apk = page.getByRole('switch', { name: 'APK' });
    await apk.waitFor();
    assert.equal(await apk.getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByLabel('Direct APK link').inputValue(), APK);
    assert.equal(await page.getByText('In progress').count(), 0);

    const save = page.getByRole('button', { name: 'Save', exact: true });
    await page.getByRole('switch', { name: 'App Store' }).click();
    await save.click();
    await page.getByText('Give a link before you switch this on.').waitFor();
    assert.equal(saved.length, 0);

    await page.getByLabel('App Store link').fill('https://ios.example.test/app');
    await apk.click();
    await save.click();
    await page.getByText('The app release details are saved.').first().waitFor();
    assert.equal(saved.length, 1);
    assert.deepEqual(
      [saved[0]!.p_ios_on, saved[0]!.p_apk_on, saved[0]!.p_apk_url],
      [true, false, APK]
    );
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.ok(extra <= 0, 'sideways scroll');
    await page.context().close();
  });
});
