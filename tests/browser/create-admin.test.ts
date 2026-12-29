/** A super admin makes an admin account, through the real server route. A small stand-in plays Supabase. */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { BASE_URL, PASSWORD, SUPABASE_URL, USER_ID, openPage, session } from './app.ts';

const NEW_ID = '00000000-0000-4000-8000-000000000008';
const TAKEN = 'taken@example.test';

interface Account {
  email: string;
  password: string;
  email_confirm: boolean;
  roles: string[];
}

/** The roles of the person who asks. */
let callerRoles: string[];
/** The accounts made during one test. */
let created: Record<string, Account>;
/** Why the database refuses the role, if it does. */
let refusal: string | null;
/** The reason kept in the audit log. */
let savedReason: string | undefined;
/** Who asked for the role: the signed-in person or the server itself. */
let grantedBy: string | undefined;

const supabase = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const { pathname, searchParams } = new URL(request.url ?? '/', SUPABASE_URL);
  const { method } = request;
  const send = (json: unknown, status = 200) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(json));
  };

  if (pathname === '/rest/v1/rpc/take_request_slot') return send(0);
  if (pathname === '/rest/v1/rpc/check_signup_duplicates') {
    return send({ phone_exists: false, email_exists: JSON.parse(body).p_email === TAKEN });
  }
  if (pathname === '/auth/v1/user') {
    const signedIn = request.headers.authorization === `Bearer ${session.access_token}`;
    return signedIn ? send(session.user) : send({ code: 'bad_jwt', message: 'invalid' }, 403);
  }
  if (pathname === '/auth/v1/admin/users' && method === 'POST') {
    const { email, password, email_confirm } = JSON.parse(body);
    // The database makes every new account a pet owner
    created[NEW_ID] = { email, password, email_confirm, roles: ['owner'] };
    return send({ id: NEW_ID, email });
  }
  if (pathname === `/auth/v1/admin/users/${NEW_ID}` && created[NEW_ID]) {
    // The library reads the account before it deletes it
    if (method === 'DELETE') delete created[NEW_ID];
    return send({ id: NEW_ID, email: created[NEW_ID]?.email });
  }
  if (pathname === '/rest/v1/rpc/change_admin_role') {
    if (refusal) return send({ code: '42501', message: refusal }, 403);
    grantedBy = request.headers.authorization;
    const { p_user_id, p_role, p_reason } = JSON.parse(body);
    savedReason = p_reason;
    created[p_user_id]!.roles.push(p_role);
    return send(null);
  }
  if (pathname === '/rest/v1/user_roles') {
    if (method === 'DELETE') {
      const account = created[searchParams.get('user_id')!.replace('eq.', '')]!;
      const gone = searchParams.get('role')!.replace('eq.', '');
      account.roles = account.roles.filter((role) => role !== gone);
      return send([]);
    }
    return send(callerRoles.map((role) => ({ user_id: USER_ID, role, status: 'verified' })));
  }
  if (pathname === '/rest/v1/profiles') {
    const row = { id: USER_ID, account_status: 'active', is_blocked: false };
    return send((request.headers.accept ?? '').includes('vnd.pgrst.object') ? row : [row]);
  }
  return send({ message: 'not found' }, 404);
});

const details = { email: 'New.Admin@Example.test', password: 'invented-1', role: 'admin' };

async function create(change: object = {}, token: string | null = session.access_token) {
  const response = await fetch(`${BASE_URL}/api/superadmin/admins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ action: 'create', ...details, ...change }),
  });
  const { code, emailed } = await response.json();
  return { status: response.status, code, emailed };
}

describe('Creating an admin account', () => {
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
    callerRoles = ['superadmin'];
    created = {};
    refusal = null;
    grantedBy = undefined;
  });

  test('the account can log in at once and is only an admin', async () => {
    // The tests have no mailbox. The account is made all the same, and the answer says so.
    assert.deepEqual(await create(), { status: 201, code: undefined, emailed: false });
    // The database refuses a reason of fewer than 10 characters
    assert.ok(savedReason!.length >= 10);
    assert.deepEqual(created[NEW_ID], {
      email: 'new.admin@example.test',
      password: details.password,
      email_confirm: true,
      roles: ['admin'],
    });
    // The database checks the super admin, so the request must be made in their name
    assert.equal(grantedBy, `Bearer ${session.access_token}`);
  });

  test('nobody but a super admin can do it', async () => {
    assert.equal((await create({}, null)).status, 401);
    assert.equal((await create({}, 'not-a-session')).status, 401);
    for (const roles of [[], ['owner'], ['admin']]) {
      callerRoles = roles;
      assert.equal((await create()).status, 403);
    }
    assert.deepEqual(created, {});
  });

  test('wrong details create nothing', async () => {
    for (const [change, status, code] of [
      [{ email: 'not-an-email' }, 400, 'email_invalid'],
      [{ email: TAKEN.toUpperCase() }, 409, 'email_taken'],
      [{ password: 'short1' }, 400, 'password_weak'],
      [{ password: 'lettersonly' }, 400, 'password_weak'],
      [{ role: 'vet' }, 400, undefined],
    ] as const) {
      assert.deepEqual(await create(change), { status, code, emailed: undefined });
    }
    assert.deepEqual(created, {});
  });

  test('someone who already has an account becomes an admin without a reason', async () => {
    created[NEW_ID] = { email: TAKEN, password: 'their-own-1', email_confirm: true, roles: ['owner'] };
    const change = { action: 'grant', user_id: NEW_ID };
    assert.deepEqual(await create(change), { status: 200, code: undefined, emailed: false });
    assert.deepEqual(created[NEW_ID].roles, ['owner', 'admin']);
    assert.equal(created[NEW_ID].password, 'their-own-1');

    // Taking the role away still needs one
    assert.equal((await create({ ...change, action: 'remove' })).code, 'reason_required');
  });

  test('no account stays behind when the database refuses the role', async () => {
    refusal = 'only_superadmin';
    assert.deepEqual(await create(), { status: 403, code: 'only_superadmin', emailed: undefined });
    assert.deepEqual(created, {});
  });

  test('the form explains mistakes, asks for no reason and then empties itself', async () => {
    const page = await openPage(browser, '/en/staff-login', { roles: [['superadmin', 'verified']] }, 360);
    await page.locator('input[type=email]').fill(session.user.email);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL((url) => !url.pathname.includes('staff-login'));
    await page.goto('/en/superadmin/admins');

    const submit = page.getByRole('button', { name: 'Create account' });
    await submit.click();
    await page.getByText('Enter a correct email address.').waitFor();
    await page.getByText('Use at least 8 characters with a letter and a number.').waitFor();

    const email = page.locator('#new-admin-email');
    await email.fill(TAKEN);
    await page.locator('#new-admin-password').fill(details.password);
    await submit.click();
    await page.getByText('This email already has an account.').waitFor();

    await email.fill(details.email);
    await submit.click();
    await page.getByText('the email could not be sent').waitFor();
    assert.equal(await email.inputValue(), '');
    assert.equal(await page.locator('#new-admin-password').inputValue(), '');
    assert.deepEqual(created[NEW_ID]?.roles, ['admin']);
    const [content, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(content! <= width!, 'the page scrolls sideways');
  });
});
