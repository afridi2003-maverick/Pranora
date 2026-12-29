/** Signing in, and choosing which dashboard to open. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, PASSWORD, chooseRole, openPage, session, type Person } from './app.ts';

const text = (locale: 'bn' | 'en', file: string) =>
  JSON.parse(
    fs.readFileSync(
      new URL(`../../packages/i18n/locales/${locale}/${file}.json`, import.meta.url),
      'utf8'
    )
  );
const login = text('en', 'auth').login;
const { gate, roles: roleNames } = text('en', 'dash-core');

const HOME: Record<string, string> = {
  consumer: '/en/dashboard/consumer',
  doctor: '/en/dashboard/doctor',
  rescuer: '/en/dashboard/rescuer',
  vendor: '/en/dashboard/vendor',
  provider: '/en/provider/dashboard',
  shelter: '/en/shelter/dashboard',
};

const everyRole: Person = {
  roles: [
    ['vet', 'verified'],
    ['rescuer', 'verified'],
    ['shelter', 'verified'],
    ['provider', 'verified'],
  ],
  businesses: ['vet_clinic', 'pet_shop', 'groomer'],
};

async function signIn(page: Page, role = '', password = PASSWORD): Promise<void> {
  await chooseRole(page, role);
  await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: login.submit, exact: true }).click();
}

/** Waits for the address, then makes sure that the page does not move on from it. */
async function assertLandsOn(page: Page, path: string): Promise<void> {
  await page.waitForURL(BASE_URL + path);
  await page.locator('h1').first().waitFor();
  await page.waitForTimeout(500);
  assert.equal(page.url(), BASE_URL + path);
}

describe('Login', { concurrency: 4 }, () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  for (const [role, home] of Object.entries(HOME)) {
    test(`choosing ${role} opens that dashboard`, async () => {
      const page = await openPage(browser, '/en/login', everyRole);
      await signIn(page, role);
      await assertLandsOn(page, home);
      assert.equal(await page.getByText(gate.noRoleTitle).count(), 0);
    });
  }

  test('choosing nothing opens the most important dashboard, later the last one used', async () => {
    const page = await openPage(browser, '/en/login', everyRole);
    await signIn(page);
    await assertLandsOn(page, HOME.doctor!);

    const other = await openPage(browser, '/en/login', everyRole);
    await signIn(other, 'rescuer');
    await assertLandsOn(other, HOME.rescuer!);
    await other.goto('/en/dashboard');
    await assertLandsOn(other, HOME.rescuer!);
  });

  const closed: Array<[string, Person, string]> = [
    ['not held', {}, gate.noRoleTitle],
    ['still being reviewed', { roles: [['vet', 'pending']] }, gate.pendingTitle],
    ['refused by an admin', { roles: [['vet', 'rejected']] }, gate.rejectedTitle],
  ];
  for (const [state, person, title] of closed) {
    test(`a role that is ${state} stays closed`, async () => {
      const page = await openPage(browser, '/en/login', person);
      await signIn(page, 'doctor');
      await page.getByRole('heading', { name: title }).waitFor();

      // The refused choice is not remembered either
      await page.goto('/en/dashboard');
      await assertLandsOn(page, HOME.consumer!);
    });
  }

  test('admin is not offered, and cannot be asked for in the address', async () => {
    const page = await openPage(browser, '/en/login');
    const offered = await page
      .locator('fieldset input[type=radio]')
      .evaluateAll((options) => options.map((option) => (option as HTMLInputElement).value));
    assert.deepEqual(offered.sort(), ['', ...Object.keys(HOME)].sort());

    await signIn(page);
    await assertLandsOn(page, HOME.consumer!);
    for (const role of ['admin', 'superadmin']) {
      await page.goto(`/en/dashboard?as=${role}`);
      await assertLandsOn(page, HOME.consumer!);
    }
  });

  test('a visitor returns to the page they came from, unless they choose a work role', async () => {
    for (const [role, path] of [
      ['', '/en/pets'],
      ['consumer', '/en/pets'],
      ['doctor', HOME.doctor!],
    ] as const) {
      const page = await openPage(browser, '/en/login?next=/en/pets', everyRole);
      await signIn(page, role);
      await assertLandsOn(page, path);
    }
  });

  test('a slow connection does not lose the page the visitor came from', async () => {
    const slow: Person = { ...everyRole, rolesDelay: 1500 };
    for (const path of ['/en/login', '/en/staff-login']) {
      const page = await openPage(browser, `${path}?next=/en/pets`, slow);
      if (path === '/en/login') await signIn(page);
      else {
        await page.locator('input[type=email]').fill('staff@example.test');
        await page.locator('input[type=password]').fill(PASSWORD);
        await page.locator('form button[type=submit]').click();
      }
      await page.waitForURL(`${BASE_URL}/en/pets`);
      await page.waitForTimeout(2500);
      assert.equal(page.url(), `${BASE_URL}/en/pets`);
    }
  });

  test('an address of another site is not followed after signing in', async () => {
    for (const next of ['https://example.com/', '//example.com']) {
      const page = await openPage(browser, `/en/login?next=${encodeURIComponent(next)}`);
      await signIn(page);
      await assertLandsOn(page, HOME.consumer!);
    }
  });

  test('a wrong password shows a message and signs nobody in', async () => {
    const page = await openPage(browser, '/en/login', everyRole);
    await signIn(page, 'doctor', 'wrong-password-1');
    await page.locator('main [role=alert], form [role=alert], [role=alert]:not(:empty)').first().waitFor();
    assert.equal(page.url(), `${BASE_URL}/en/login`);

    await page.goto('/en/dashboard/doctor');
    await page.getByText(gate.signedOutTitle).or(page.locator('fieldset')).first().waitFor();
  });

  test('an empty form is refused before anything is sent', async () => {
    const page = await openPage(browser, '/en/login');
    let sent = 0;
    page.on('request', (request) => {
      if (/\/auth\/(v1\/token|login|rate-limit)/.test(request.url())) sent++;
    });
    await page.locator('fieldset:enabled').waitFor();
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await page.getByText(login.identifierInvalid).waitFor();
    await page.getByText(login.passwordRequired).waitFor();
    assert.equal(sent, 0);
  });

  test('signing in with a phone number keeps the chosen role', async () => {
    const page = await openPage(browser, '/en/login', everyRole);
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({ json: { success: true, session } })
    );
    await chooseRole(page, 'vendor');
    await page.locator('#login-identifier').fill('01712345678');
    await page.locator('#login-password').fill(PASSWORD);
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await assertLandsOn(page, HOME.vendor!);
  });

  test('a login that still needs the emailed code keeps the chosen role', async () => {
    const page = await openPage(browser, '/en/login?next=/en/pets', everyRole);
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({ json: { success: false, otpRequired: true, phone: '+8801712345678' } })
    );
    await page.route('**/api/auth/verify-otp', (route) =>
      route.fulfill({ json: { success: true, session } })
    );
    await chooseRole(page, 'vendor');
    await page.locator('#login-identifier').fill('01712345678');
    await page.locator('#login-password').fill(PASSWORD);
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await page.locator('#otp-code').fill('12345678');
    await page.locator('form button[type=submit]').click();
    await assertLandsOn(page, HOME.vendor!);
  });

  test('after sign up a work role asks for its details, a pet owner returns to their page', async () => {
    for (const [role, path] of [
      ['doctor', '/en/onboarding/roles?apply=doctor'],
      ['', '/en/pets'],
    ] as const) {
      const page = await openPage(browser, '/en/signup?next=/en/pets', { rolesDelay: 1000 });
      await page.route('**/api/auth/signup', (route) =>
        route.fulfill({ json: { success: true, otpRequired: true, phone: '+8801712345678' } })
      );
      await page.route('**/api/auth/verify-otp', (route) =>
        route.fulfill({ json: { success: true, session } })
      );
      await page.waitForLoadState('networkidle');
      if (role) {
        await chooseRole(page, 'rescuer');
        await chooseRole(page, role);
        assert.equal(await page.locator('fieldset input:checked').count(), 1);
      }
      await page.getByLabel(/^Full Name/).fill('Test Person');
      await page.getByLabel(/^Phone Number/).fill('01712345678');
      await page.getByLabel(/^Email/).fill('person@example.test');
      const passwords = page.locator('input[type=password]');
      await passwords.nth(0).fill(PASSWORD);
      await passwords.nth(1).fill(PASSWORD);
      await page.locator('form button[type=submit]').click();
      await page.locator('#otp-code').fill('12345678');
      await page.locator('form button[type=submit]').click();
      await page.waitForURL(BASE_URL + path);
      await page.waitForTimeout(1500);
      assert.equal(page.url(), BASE_URL + path);
    }
  });

  test('a demo button opens its own dashboard, whatever the list says', async () => {
    const page = await openPage(browser, '/en/login');
    await chooseRole(page, 'doctor');
    await page.getByRole('button', { name: roleNames.vendor, exact: true }).click();
    await assertLandsOn(page, HOME.vendor!);
  });

  test('a visitor orders from the home page without an account', async () => {
    const page = await openPage(browser, '/en', {}, 1280);
    const header = page.locator('header');
    await header.getByRole('link', { name: 'Sign In' }).waitFor();
    await header.getByRole('link', { name: 'Sign Up' }).waitFor();
    assert.equal(await header.getByRole('link', { name: 'Get the app' }).count(), 0);
    for (const link of [header.getByRole('link', { name: 'Pranora Shop' }), page.getByRole('link', { name: 'Order now' })]) {
      await link.click();
      await page.waitForURL(`${BASE_URL}/en/shop`);
      await page.goto('/en');
    }
  });

  test('the Bangla page names every role and fits a small phone', async () => {
    const page = await openPage(browser, '/bn/login', {}, 360);
    const bn = text('bn', 'dash-core').roles;
    const names = await page.locator('fieldset label').allInnerTexts();
    assert.deepEqual(names.slice(1).sort(), Object.keys(HOME).map((role) => bn[role]).sort());
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(sideways, false);
  });
});
