/** Unread notifications: the number on the bell, and the note on the dashboard after signing in. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage, type Person } from './app.ts';

const notice = (n: number) => ({
  id: `cccccccc-0000-4000-8000-00000000000${n}`,
  user_id: USER_ID,
  title_bn: `খবর ${n}`,
  title_en: `News ${n}`,
  body_bn: 'লেখা',
  body_en: 'Text',
  data: { type: 'announcement' },
  channel: 'in_app',
  read_at: null as string | null,
  created_at: '2026-12-31T00:00:00Z',
});

describe('Unread notifications', { concurrency: 2 }, () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  /** Signs in with this many unread notifications, after leaving from the notifications page. */
  async function signIn(unread: number, person: Person, home: string, width = 1280, locale = 'en'): Promise<Page> {
    const rows = Array.from({ length: unread }, (_, i) => notice(i + 1));
    const page = await openPage(browser, `/${locale}/login?next=/${locale}/notifications`, person, width);
    await page.route(`${SUPABASE_URL}/rest/v1/notifications*`, (route) => {
      const request = route.request();
      const id = new URL(request.url()).searchParams.get('id')?.replace('eq.', '');
      if (request.method() === 'PATCH') {
        for (const row of rows) if (!id || row.id === id) row.read_at = '2027-01-01T00:00:00Z';
      }
      const left = rows.filter((row) => !row.read_at).length;
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
          'access-control-expose-headers': '*',
          'content-range': `*/${left}`,
        },
        json: rows,
      });
    });
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/${locale}/${home}`);
    await page.locator('h1').first().waitFor();
    return page;
  }

  const people: Array<[string, string, Person]> = [
    ['a pet owner', 'dashboard/consumer', {}],
    ['a doctor', 'dashboard/doctor', { roles: [['vet', 'verified']] }],
    ['a shop owner', 'dashboard/vendor', { roles: [['provider', 'verified']], businesses: ['pet_shop'] }],
    ['a rescuer', 'dashboard/rescuer', { roles: [['rescuer', 'verified']] }],
    ['a shelter', 'shelter/dashboard', { roles: [['shelter', 'verified']] }],
    ['an admin', 'admin', { roles: [['admin', 'verified']] }],
    ['a super admin', 'superadmin', { roles: [['superadmin', 'verified']] }],
  ];
  for (const [name, home, person] of people) {
    test(`${name} opens their dashboard, which tells them about one`, async () => {
      const page = await signIn(1, person, home);
      await page.getByRole('link', { name: 'You have 1 new notification' }).waitFor();
      const bell = page.locator('header').getByRole('link', { name: 'Notifications, 1 unread' });
      assert.equal(await bell.innerText(), '1');
      assert.equal(page.url(), `${BASE_URL}/en/${home}`);
    });
  }

  test('reading them takes the number away', async () => {
    const page = await signIn(2, {}, 'dashboard/consumer');
    await page.getByRole('link', { name: 'You have 2 new notifications' }).click();
    await page.waitForURL(`${BASE_URL}/en/notifications`);
    const badge = page.locator('header [data-unread-badge]');
    await page.getByRole('button', { name: 'Mark as read', exact: true }).first().click();
    await page.locator('header').getByRole('link', { name: 'Notifications, 1 unread' }).waitFor();
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await badge.waitFor({ state: 'detached' });
  });

  test('nothing is shown when there are none', async () => {
    const page = await signIn(0, {}, 'dashboard/consumer');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('[data-unread-badge]').count(), 0);
    assert.equal(await page.getByText(/new notification/).count(), 0);
  });

  test('a phone shows it in Bangla in the bottom bar', async () => {
    const page = await signIn(1, {}, 'dashboard/consumer', 360, 'bn');
    await page.getByText('আপনার ১টি নতুন নোটিফিকেশন আছে').waitFor();
    assert.equal(await page.locator('nav [data-unread-badge]:visible').innerText(), '১');
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(sideways, false);
  });

  for (const [name, home, person] of people) {
    test(`${name} can report a rescue from their dashboard`, async () => {
      const page = await signIn(1, person, home);
      // The menu, or the links above the dashboards that have none
      await page.locator('a[href="/en/rescue/report"]:visible', { hasText: 'Report a rescue' }).first().click();
      await page.waitForURL(`${BASE_URL}/en/rescue/report`);
      await page.locator('form').first().waitFor();
      if (home !== 'shelter/dashboard') await page.locator(`nav a[href="/en/${home}"]`).first().waitFor();
      assert.equal(await page.locator('main').count(), 1);
      assert.equal(await page.locator('h1').count(), 1);
    });
  }

  for (const [name, home, person] of people.filter(([, home]) => home !== 'shelter/dashboard')) {
    test(`${name} sees the lost pets, but only an owner reports one`, async () => {
      const page = await signIn(0, person, home);
      const menu = page.locator(`nav:has(a[href="/en/${home}"])`);
      await menu.locator('a[href="/en/rescue/lost-found"]').first().click();
      await page.waitForURL(`${BASE_URL}/en/rescue/lost-found`);
      await menu.first().waitFor();
      await page.getByLabel('Report type').waitFor();
      assert.equal(await page.locator('h1').count(), 1);

      assert.equal(await page.locator('h1').innerText(), 'Lost pet notices');
      assert.equal(await menu.locator('a[href="/en/rescue/lost-found"]').first().innerText(), 'Lost pet notices');

      const isOwner = home === 'dashboard/consumer';
      const report = menu.locator('a', { hasText: 'Report a lost pet' });
      assert.equal(await report.count(), isOwner ? 1 : 0);
      assert.equal(await page.locator('main').getByRole('link').filter({ hasText: /report/i }).count(), 0);
      if (isOwner) {
        await report.click();
        await page.getByRole('button', { name: 'Post notice' }).waitFor();
        assert.equal(await page.locator('h1').innerText(), 'Report a lost pet');
        assert.deepEqual(await menu.locator('[aria-current=page]').allInnerTexts(), ['Report a lost pet']);
        // It is no rescue: nothing asks for the kind or how urgent it is
        assert.equal(await page.getByText('Urgency Level').count(), 0);
      } else {
        await page.goto('/en/rescue/lost-found/report');
        await page.getByText('Only pet owners can report a lost pet.').waitFor();
        assert.equal(await page.locator('main form').count(), 0);
        // With the menu of their own dashboard
        await menu.first().waitFor();
      }
      await menu.locator('a[href="/en/rescue/report"]').first().click();
      await page.locator('button[aria-pressed=true]', { hasText: 'Injured Animal' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Lost Pet' }).count(), 0);
    });
  }

  test('no dashboard menu lists the notifications, the bell in the header opens them', async () => {
    for (const [name, home, person] of people.filter(([, home]) => home !== 'shelter/dashboard')) {
      const page = await signIn(0, person, home);
      const menu = page.locator('nav:has(a[href="/en/onboarding/roles"])');
      await menu.waitFor();
      assert.equal(await menu.locator('a[href="/en/notifications"]').count(), 0, name);
      await page.locator('header a[href="/en/notifications"]:visible').first().waitFor();
    }
  });

  test('the account page has no switch for SMS', async () => {
    const page = await signIn(0, people[1]![2], 'dashboard/doctor');
    await page.goto('/en/account');
    await page.getByLabel('Full name').waitFor();
    assert.equal(await page.locator('main').getByText(/SMS/).count(), 0);
    assert.equal(await page.locator('main').getByRole('checkbox').count(), 0);
  });

  test('a super admin switches only the AI, and the other switches keep their value', async () => {
    const page = await signIn(0, people[6]![2], 'superadmin');
    let saved: { value?: Record<string, boolean> } = {};
    await page.route('**/api/superadmin/settings', (route) => {
      if (route.request().method() === 'PATCH') {
        saved = route.request().postDataJSON();
        return route.fulfill({ json: { success: true } });
      }
      const value = { ai_vet: true, ai_call: false, shop: false, pet_taxi: false };
      return route.fulfill({ json: { settings: [{ key: 'feature_flags', value }], needsMigration: false } });
    });
    await page.goto('/en/superadmin/settings');
    await page.getByRole('button', { name: 'Save features' }).waitFor();
    // Maintenance and the two for the AI
    assert.equal(await page.getByRole('checkbox').count(), 3);
    await page.getByRole('checkbox').nth(2).check();
    await page.getByRole('button', { name: 'Save features' }).click();
    await page.getByText('Settings saved').first().waitFor();
    assert.equal(saved.value?.ai_call, true);
    assert.equal(saved.value?.shop, false);
    assert.equal(saved.value?.pet_taxi, false);
  });

  test('a doctor and an admin keep their own menu on the notifications page', async () => {
    for (const [, home, person] of [people[1]!, people[5]!]) {
      const page = await signIn(1, person, home);
      await page.goto('/en/notifications');
      await page.locator(`nav a[href="/en/${home}"]`).first().waitFor();
      assert.equal(await page.locator('nav a[href="/en/pets"]').count(), 0);
      assert.equal(await page.locator('main').count(), 1);
      assert.equal(await page.locator('h1').count(), 1);
    }
  });
});
