/** Doctors and pet shop owners have no AI assistant: no links to it, and its page is closed. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, fillLogin, openPage, type Person } from './app.ts';

const WITHOUT_AI: Array<[string, string, Person]> = [
  ['a pet shop owner', 'vendor', { roles: [['provider', 'verified']], businesses: ['pet_shop'] }],
  ['a doctor', 'doctor', { roles: [['vet', 'verified']] }],
  ['a clinic owner', 'doctor', { roles: [['provider', 'verified']], businesses: ['vet_clinic'] }],
];
const PAGES = ['', 'dashboard/consumer', 'services', 'emergency', 'shop', 'notifications'];

describe('Who has the AI assistant', { concurrency: 2 }, () => {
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

  for (const [name, dashboard, person] of WITHOUT_AI) {
    test(`${name} sees no link to it and cannot open it`, async () => {
      const page = await signIn(person, `dashboard/${dashboard}`);
      assert.equal(await page.locator('a[href$="/assistant"]').count(), 0);
      for (const path of PAGES) assert.equal(await aiLinks(page, path), 0, `/en/${path}`);
      await page.goto('/en/assistant');
      await page.getByText('Doctor and shop accounts do not have the AI assistant.').waitFor();
      assert.equal(await page.locator('textarea').count(), 0);
    });
  }

  test('a pet owner still has it', async () => {
    const page = await signIn({}, 'dashboard/consumer');
    assert.ok((await aiLinks(page, 'emergency')) > 0);
    await page.goto('/en/assistant');
    await page.locator('textarea').first().waitFor();
  });
});
