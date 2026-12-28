/** Logging in by phone, through the real server routes. A small stand-in plays Supabase for them. */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { BASE_URL, PASSWORD, SUPABASE_URL, USER_ID, openPage, session } from './app.ts';

const EMAIL = session.user.email;
const OTHER_ID = '00000000-0000-4000-8000-000000000009';
const TAKEN = '+8801812345678';

/** The mobile number on each invented account. */
let phones: Record<string, string | null>;
/** Set to make the account lookup fail, as when Supabase is down. */
let lookupFails: boolean;

const supabase = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const { pathname, searchParams } = new URL(request.url ?? '/', SUPABASE_URL);
  const send = (json: unknown, status = 200) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(json));
  };

  if (pathname === '/rest/v1/rpc/take_request_slot') return send(0);
  if (pathname === '/auth/v1/user') {
    const signedIn = request.headers.authorization === `Bearer ${session.access_token}`;
    return signedIn ? send(session.user) : send({ code: 'bad_jwt', message: 'invalid' }, 403);
  }
  if (pathname.startsWith('/auth/v1/admin/users/')) {
    if (lookupFails) return send({ message: 'down' }, 500);
    return send({ ...session.user, id: pathname.split('/').pop() });
  }
  if (pathname === '/auth/v1/token') {
    const { email, password } = JSON.parse(body);
    if (email === EMAIL && password === PASSWORD) return send(session);
    return send({ error_code: 'invalid_credentials', message: 'Invalid login credentials' }, 400);
  }
  if (pathname === '/rest/v1/profiles') {
    const is = (column: string, value: string | null) => {
      const filter = searchParams.get(column);
      if (!filter) return true;
      if (filter === 'is.null') return value === null;
      return filter.startsWith('neq.') ? filter !== `neq.${value}` : filter === `eq.${value}`;
    };
    const rows = Object.keys(phones).filter((id) => is('id', id) && is('phone', phones[id]!));
    if (request.method === 'PATCH') {
      const { phone } = JSON.parse(body);
      if (rows.length && Object.values(phones).includes(phone)) {
        return send({ code: '23505', message: 'duplicate key' }, 409);
      }
      for (const id of rows) phones[id] = phone;
    }
    return send(rows.map((id) => ({ id })));
  }
  return send({ message: 'not found' }, 404);
});

async function post(path: string, body: object, token?: string) {
  const response = await fetch(`${BASE_URL}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ locale: 'en', ...body }),
  });
  return { status: response.status, ...(await response.json()) };
}
const logIn = (phone: string, password = PASSWORD) => post('login', { phone, password });

describe('Phone login', () => {
  let browser: Browser;
  before(async () => {
    await new Promise<void>((resolve) => supabase.listen(Number(new URL(SUPABASE_URL).port), resolve));
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(async () => {
    await browser?.close();
    supabase.closeAllConnections();
    supabase.close();
  });
  beforeEach(() => {
    phones = { [USER_ID]: null, [OTHER_ID]: TAKEN };
    lookupFails = false;
  });

  test('every way of typing the number signs in', async () => {
    phones[USER_ID] = '+8801712345678';
    for (const typed of ['01712345678', '01712-345678', '8801712345678', '+880 1712 345678']) {
      assert.equal((await logIn(typed)).success, true, typed);
    }
    assert.equal((await logIn('01712345678', 'wrong-pass-1')).code, 'INVALID_CREDENTIALS');
  });

  test('an unknown number is answered exactly like a wrong password', async () => {
    phones[USER_ID] = '+8801712345678';
    assert.deepEqual(await logIn('01912345678'), await logIn('01712345678', 'wrong-pass-1'));
  });

  test('a failed lookup is not reported as a wrong password', async () => {
    phones[USER_ID] = '+8801712345678';
    lookupFails = true;
    assert.equal((await logIn('01712345678')).code, 'SERVER_ERROR');
  });

  test('an account without a number can add it, and then log in with it', async () => {
    assert.equal((await logIn('01712345678')).code, 'INVALID_CREDENTIALS');

    const page = await openPage(browser, '/en/login', { phone: null }, 360);
    // Opens once the page has started; what is typed before that would be lost
    await page.locator('#login-role').selectOption('');
    await page.locator('#login-identifier').fill(EMAIL);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/dashboard/consumer`);

    const save = page.locator('form:has(#add-phone) button[type=submit]');
    await page.locator('#add-phone').fill('123');
    await save.click();
    await page.getByText('Enter a valid Bangladeshi mobile number.').waitFor();
    assert.equal(phones[USER_ID], null);

    await page.locator('#add-phone').fill('01712345678');
    const saved = page.waitForResponse('**/api/auth/phone');
    await save.click();
    assert.equal((await saved).status(), 200);
    assert.equal(phones[USER_ID], '+8801712345678');
    assert.equal((await logIn('01712345678')).success, true);
  });

  test('dashboards with their own frame ask for the number too', async () => {
    const page = await openPage(browser, '/en/login', { phone: null, roles: [['shelter', 'verified']] });
    await page.locator('#login-role').selectOption('shelter');
    await page.locator('#login-identifier').fill(EMAIL);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/shelter/dashboard`);
    await page.locator('#add-phone').waitFor();
    assert.equal(await page.locator('#add-phone').count(), 1);
  });

  test('the card stays away from an account that has a number', async () => {
    const page = await openPage(browser, '/en/login');
    // Opens once the page has started; what is typed before that would be lost
    await page.locator('#login-role').selectOption('');
    await page.locator('#login-identifier').fill(EMAIL);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/dashboard/consumer`);
    await page.waitForTimeout(1000);
    assert.equal(await page.locator('#add-phone').count(), 0);
  });

  test('a number can only be added by the account itself, once, and not from someone else', async () => {
    const add = (phone: string, token?: string) => post('phone', { phone }, token);
    assert.equal((await add('01712345678')).status, 401);
    assert.equal((await add('01712345678', 'not-a-session')).status, 401);
    assert.equal((await add(TAKEN, session.access_token)).code, 'DUPLICATE_ACCOUNT');
    assert.equal(phones[USER_ID], null);

    assert.equal((await add('01712345678', session.access_token)).success, true);
    assert.equal((await add('01912345678', session.access_token)).code, 'DUPLICATE_ACCOUNT');
    assert.deepEqual(phones, { [USER_ID]: '+8801712345678', [OTHER_ID]: TAKEN });
  });
});
