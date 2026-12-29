/** Saving your own account, also when the photo cannot be stored. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, fillLogin, openPage } from './app.ts';

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** The account page of an admin, and what it sends to the profile table. */
async function openAccount(
  browser: Browser,
  photoStatus: number
): Promise<{ page: Page; saved: Array<Record<string, unknown>> }> {
  const page = await openPage(
    browser,
    '/en/login?next=/en/account',
    { roles: [['admin', 'verified']] },
    1280
  );
  const saved: Array<Record<string, unknown>> = [];
  await page.route(`${SUPABASE_URL}/rest/v1/profiles*`, async (route) => {
    if (route.request().method() === 'PATCH') saved.push(route.request().postDataJSON());
    await route.fallback();
  });
  await page.route(`${SUPABASE_URL}/storage/v1/object/photos/**`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    await route.fulfill({
      status: photoStatus,
      headers: { 'access-control-allow-origin': '*' },
      json: photoStatus === 200 ? { Key: 'photos/a.jpg', Id: 'a' } : { message: 'Bucket not found' },
    });
  });
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}/en/account`);

  await page.getByLabel('Full name').fill('New Name');
  await page.locator('input[type=file]').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: Buffer.from(PNG, 'base64'),
  });
  await page.locator('img[src^="data:image/jpeg"]').waitFor();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  return { page, saved };
}

describe('My account', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('a photo that cannot be stored does not lose the other changes', async () => {
    const { page, saved } = await openAccount(browser, 400);
    await page.getByText('Your details are saved, but the photo could not be uploaded.').waitFor();
    assert.equal(saved.length, 1);
    assert.equal(saved[0]!.full_name, 'New Name');
    assert.ok(!('avatar_url' in saved[0]!));
  });

  test('a new photo is stored and its address is saved', async () => {
    const { page, saved } = await openAccount(browser, 200);
    await page.getByText('Your account is saved.').waitFor();
    assert.equal(saved[0]!.full_name, 'New Name');
    assert.match(String(saved.at(-1)!.avatar_url), /\/storage\/v1\/object\/public\/photos\/.+\.jpeg$/);
  });
});
