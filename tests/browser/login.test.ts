/** Signing in, and which dashboard opens then. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import {
  BASE_URL,
  chooseRole,
  fillLogin,
  openPage,
  PASSWORD,
  type Person,
  session,
  USER_ID,
} from './app.ts';

const text = (locale: 'bn' | 'en', file: string) =>
  JSON.parse(
    fs.readFileSync(
      new URL(`../../packages/i18n/locales/${locale}/${file}.json`, import.meta.url),
      'utf8'
    )
  );
const login = text('en', 'auth').login;
const { gate, requests, roles: roleNames, switcher } = text('en', 'dash-core');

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

async function signIn(page: Page, password = PASSWORD): Promise<void> {
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`, password);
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

  const accounts: Record<string, Person> = {
    consumer: {},
    doctor: { roles: [['vet', 'verified']] },
    rescuer: { roles: [['rescuer', 'verified']] },
    vendor: { roles: [['provider', 'verified']], businesses: ['pet_shop'] },
    provider: { roles: [['provider', 'verified']], businesses: ['groomer'] },
    shelter: { roles: [['shelter', 'verified']] },
  };
  for (const [role, home] of Object.entries(HOME)) {
    test(`a ${role} account opens its own dashboard`, async () => {
      const page = await openPage(browser, '/en/login', accounts[role]);
      await signIn(page);
      await assertLandsOn(page, home);
      assert.equal(await page.getByText(gate.noRoleTitle).count(), 0);
    });
  }

  test('nobody is asked for an account type', async () => {
    const page = await openPage(browser, '/en/login');
    await page.locator('#login-identifier').waitFor();
    assert.equal(await page.locator('input[type=radio]').count(), 0);
  });

  test('with several roles the most important opens, and later the last one used', async () => {
    const page = await openPage(browser, '/en/login', everyRole);
    await signIn(page);
    await assertLandsOn(page, HOME.doctor!);
    await page.goto(HOME.rescuer!);
    await assertLandsOn(page, HOME.rescuer!);
    await page.goto('/en/dashboard');
    await assertLandsOn(page, HOME.rescuer!);
  });

  const everyDashboard: Array<[string, string, Person]> = [
    ...Object.entries(HOME).map(([role, home]): [string, string, Person] => [
      role,
      home,
      accounts[role]!,
    ]),
    ['admin', '/en/admin', { roles: [['admin', 'verified']] }],
    ['superadmin', '/en/superadmin', { roles: [['superadmin', 'verified']] }],
  ];
  for (const [role, home, person] of everyDashboard) {
    test(`${role}: one role gives no way to switch, a second one does`, async () => {
      const page = await openPage(browser, '/en/login', person, 1280);
      await signIn(page);
      await assertLandsOn(page, home);
      await page
        .getByText(roleNames[role as keyof typeof roleNames], { exact: true })
        .first()
        .waitFor();
      assert.equal(await page.getByLabel(switcher.label).count(), 0);

      const second: [string, 'verified'] = [role === 'consumer' ? 'rescuer' : 'owner', 'verified'];
      const both = await openPage(
        browser,
        '/en/login',
        { ...person, roles: [...(person.roles ?? [['owner', 'verified']]), second] },
        1280
      );
      await signIn(both);
      await both.waitForURL((url) => !url.pathname.includes('/login'));
      await both.goto(home);
      await assertLandsOn(both, home);
      const other = role === 'consumer' ? 'rescuer' : 'consumer';
      await both.getByLabel(switcher.label).selectOption(other);
      await assertLandsOn(both, HOME[other]!);
    });
  }

  test('a doctor who also keeps pets switches there and back', async () => {
    const both: Person = { roles: [['vet', 'verified'], ['owner', 'verified']] };
    const page = await openPage(browser, '/en/login', both);
    await signIn(page);
    await assertLandsOn(page, HOME.doctor!);
    await page.getByLabel(switcher.label).selectOption('consumer');
    await assertLandsOn(page, HOME.consumer!);
    await page.getByLabel(switcher.label).selectOption('doctor');
    await assertLandsOn(page, HOME.doctor!);
  });

  test('the box leads to the other dashboards, and the menu to another role', async () => {
    const page = await openPage(browser, '/en/login', everyRole, 1280);
    await signIn(page);
    await assertLandsOn(page, HOME.doctor!);
    const menu = page.locator('nav:has(a[href="/en/dashboard/doctor"])');
    await menu.getByRole('link', { name: requests.menuLabel }).waitFor();
    assert.equal(await menu.getByRole('link', { name: roleNames.rescuer }).count(), 0);
    await page.getByLabel(switcher.label).selectOption('rescuer');
    await assertLandsOn(page, HOME.rescuer!);
    await page.goto('/en/dashboard');
    await assertLandsOn(page, HOME.rescuer!);
    await page.goto(HOME.shelter!);
    await page.getByRole('link', { name: requests.menuLabel }).click();
    await page.waitForURL(`${BASE_URL}/en/onboarding/roles`);
  });

  const ROLES_PAGE = '/en/onboarding/roles';
  const closed: Array<[string, Person, string, string]> = [
    ['still being reviewed', { roles: [['vet', 'pending']] }, gate.pendingTitle, ROLES_PAGE],
    ['refused by an admin', { roles: [['vet', 'rejected']] }, gate.rejectedTitle, ROLES_PAGE],
  ];
  for (const [state, person, title, home] of closed) {
    test(`a role that is ${state} stays closed`, async () => {
      const page = await openPage(browser, '/en/login', person);
      await signIn(page);
      await assertLandsOn(page, home);
      await page.goto(HOME.doctor!);
      await page.getByRole('heading', { name: title }).waitFor();
      await page.goto('/en/dashboard');
      await assertLandsOn(page, home);
    });
  }

  test('service provider and shelter are offered to nobody, only shown to who has them', async () => {
    const cards = async (person: Person) => {
      const page = await openPage(browser, '/en/login', person);
      await signIn(page);
      await page.waitForURL((url) => !url.pathname.includes('login'));
      await page.goto(ROLES_PAGE);
      await page.getByRole('heading', { level: 2, name: roleNames.rescuer }).waitFor();
      return page.locator('main li h2').allInnerTexts();
    };
    const doctor = await cards({ roles: [['vet', 'verified']] });
    assert.ok(doctor.includes(roleNames.vendor));
    assert.ok(!doctor.includes(roleNames.provider) && !doctor.includes(roleNames.shelter));
    const shelter = await cards({ roles: [['shelter', 'verified']] });
    assert.ok(shelter.includes(roleNames.shelter) && !shelter.includes(roleNames.provider));
  });

  test('a doctor is no pet owner until they add that role themselves', async () => {
    const person: Person = { roles: [['vet', 'verified']] };
    const page = await openPage(browser, '/en/login', person);
    await signIn(page);
    await assertLandsOn(page, HOME.doctor!);
    assert.equal(await page.getByRole('option', { name: roleNames.consumer }).count(), 0);

    await page.goto(HOME.consumer!);
    await assertLandsOn(page, HOME.doctor!);
    assert.equal(await page.locator('main').count(), 1);
    await page.goto(ROLES_PAGE);

    let added: unknown;
    await page.route('**/rest/v1/user_roles*', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      added = route.request().postDataJSON();
      person.roles!.push(['owner', 'verified']);
      await route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
    });
    await page.getByRole('button', { name: requests.becomeOwner }).click();
    await page.locator(`li:has(h2) a[href="${HOME.consumer}"]`).click();
    await assertLandsOn(page, HOME.consumer!);
    assert.deepEqual(added, { user_id: USER_ID, role: 'owner', status: 'verified' });
  });

  test('a visitor returns to the page they came from, but not to another dashboard', async () => {
    for (const [next, path] of [
      ['/en/pets', '/en/pets'],
      [HOME.doctor!, HOME.vendor!],
    ] as const) {
      const page = await openPage(browser, `/en/login?next=${next}`, accounts.vendor);
      await signIn(page);
      await assertLandsOn(page, path);
    }
  });

  for (const [role, home] of Object.entries(HOME)) {
    test(`${role}: the page of another role gives way to their own dashboard`, async () => {
      for (const next of ['/en/admin', '/en/superadmin/app-release']) {
        const page = await openPage(browser, `/en/login?next=${next}`, accounts[role]);
        await signIn(page);
        await assertLandsOn(page, home);
        assert.equal(await page.getByText(gate.noRoleTitle).count(), 0);
        await page.context().close();
      }
    });
  }

  test('after signing out, the next account does not get the page of the last one', async () => {
    const page = await openPage(browser, '/en/login', accounts.vendor, 1280);
    await signIn(page);
    await assertLandsOn(page, HOME.vendor!);
    await page.locator('header').getByRole('button', { name: /^(log ?out|sign out)$/i }).first().click();
    await page.waitForURL((url) => ['/en', '/en/login'].includes(url.pathname));
    await page.waitForTimeout(1500);
    assert.equal(new URL(page.url()).searchParams.get('next'), null);
    // A visitor who was never signed in still comes back to the page they asked for
    await page.goto('/en/pets');
    await page.waitForURL(`${BASE_URL}/en/login?next=%2Fen%2Fpets`);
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
    await signIn(page, 'wrong-password-1');
    await page.locator('main [role=alert], form [role=alert], [role=alert]:not(:empty)').first().waitFor();
    assert.equal(page.url(), `${BASE_URL}/en/login`);

    await page.goto('/en/dashboard/doctor');
    await page.getByText(gate.signedOutTitle).or(page.locator('#login-identifier')).first().waitFor();
  });

  test('an empty form is refused before anything is sent', async () => {
    const page = await openPage(browser, '/en/login');
    let sent = 0;
    page.on('request', (request) => {
      if (/\/auth\/(v1\/token|login|rate-limit)/.test(request.url())) sent++;
    });
    await fillLogin(page, '', '');
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await page.getByText(login.identifierInvalid).waitFor();
    await page.getByText(login.passwordRequired).waitFor();
    assert.equal(sent, 0);
  });

  test('signing in with a phone number opens the dashboard of the account', async () => {
    const page = await openPage(browser, '/en/login', accounts.vendor);
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({ json: { success: true, session } })
    );
    await fillLogin(page, '01712345678');
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await assertLandsOn(page, HOME.vendor!);
  });

  test('a login that still needs the emailed code returns to the page as well', async () => {
    const page = await openPage(browser, '/en/login?next=/en/pets', everyRole);
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({ json: { success: false, otpRequired: true, phone: '+8801712345678' } })
    );
    await page.route('**/api/auth/verify-otp', (route) =>
      route.fulfill({ json: { success: true, session } })
    );
    await fillLogin(page, '01712345678');
    await page.getByRole('button', { name: login.submit, exact: true }).click();
    await page.locator('#otp-code').fill('12345678');
    await page.locator('form button[type=submit]').click();
    await assertLandsOn(page, '/en/pets');
  });

  test('after sign up a work role asks for its details, a pet owner returns to their page', async () => {
    for (const [role, path] of [
      ['doctor', '/en/onboarding/roles?apply=doctor'],
      ['', '/en/pets'],
    ] as const) {
      const page = await openPage(browser, '/en/signup?next=/en/pets', { rolesDelay: 1000 });
      let sent: { accountType?: string } = {};
      await page.route('**/api/auth/signup', (route) => {
        sent = route.request().postDataJSON() as typeof sent;
        return route.fulfill({ json: { success: true, otpRequired: true, phone: '+8801712345678' } });
      });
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
      assert.equal(sent.accountType, role || 'consumer');
      await page.waitForTimeout(1500);
      assert.equal(page.url(), BASE_URL + path);
    }
  });

  test('a demo button opens its own dashboard', async () => {
    const page = await openPage(browser, '/en/login');
    await fillLogin(page, '', '');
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

  test('the Bangla sign up names every role and fits a small phone', async () => {
    const page = await openPage(browser, '/bn/signup', {}, 360);
    const bn = text('bn', 'dash-core').roles;
    const names = await page.locator('fieldset label').allInnerTexts();
    assert.deepEqual(names.sort(), Object.keys(HOME).map((role) => bn[role]).sort());
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(sideways, false);
  });
});
