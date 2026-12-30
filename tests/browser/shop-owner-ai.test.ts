/** A pet shop owner has no AI assistant: no links to it, and its page is closed. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage, type Person } from './app.ts';

const SHOP: Person = { roles: [['provider', 'verified']], businesses: ['pet_shop'] };
const PAGES = ['', 'dashboard/consumer', 'services', 'emergency', 'shop', 'notifications'];

describe('AI assistant and pet shop owners', { concurrency: 2 }, () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  async function signIn(person: Person, home: string): Promise<Page> {
    const page = await openPage(browser, '/en/login', person, 1280);
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/${home}`);
    await page.locator('h1').first().waitFor();
    return page;
  }

  /** How many links to the AI a page has, once the person's roles are known. */
  async function aiLinks(page: Page, path: string): Promise<number> {
    await page.goto(`/en/${path}`);
    await page.locator('h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    return page.locator('a[href$="/assistant"]').count();
  }

  test('the owner of a pet shop sees no link to it and cannot open it', async () => {
    const page = await signIn(SHOP, 'dashboard/vendor');
    assert.equal(await page.locator('a[href$="/assistant"]').count(), 0);
    for (const path of PAGES) assert.equal(await aiLinks(page, path), 0, `/en/${path}`);
    await page.goto('/en/assistant');
    await page.getByText('Shop accounts do not have the AI assistant.').waitFor();
    assert.equal(await page.locator('textarea').count(), 0);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-shop-ai.png` });
  });

  test('a pet owner still has it', async () => {
    const page = await signIn({}, 'dashboard/consumer');
    assert.ok((await aiLinks(page, 'emergency')) > 0);
    await page.goto('/en/assistant');
    await page.locator('textarea').first().waitFor();
  });
});
