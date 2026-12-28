/** Registering a shelter. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, PASSWORD, openPage, type Person } from './app.ts';

async function openForm(browser: Browser, person: Person = {}): Promise<Page> {
  const page = await openPage(browser, '/en/login?next=/en/shelter/onboarding', person, 1280);
  // Opens once the page has started; what is typed before that would be lost
  await page.locator('#login-role').selectOption('');
  await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
  await page.locator('#login-password').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}/en/shelter/onboarding`);
  return page;
}

describe('Shelter registration', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('a wrong mobile number is named before the next step', async () => {
    const page = await openForm(browser);
    const next = page.getByRole('button', { name: 'Next' });
    await page.getByLabel('Shelter Name (English) *').fill('Test Shelter');
    await page.getByLabel('Official Contact Phone *').fill('12345');
    await next.click();
    await page.getByText('Enter a valid mobile number.').waitFor();
    assert.equal(await page.getByText('Step 1 of 4').count(), 1);

    await page.getByLabel('Official Contact Phone *').fill('01712345678');
    await next.click();
    await page.getByText('Step 2 of 4').waitFor();
  });

  test('an account with a shelter is not asked to register again', async () => {
    const page = await openForm(browser, { businesses: ['shelter'] });
    await page.getByText('Your shelter is registered already.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Next' }).count(), 0);
  });
});
