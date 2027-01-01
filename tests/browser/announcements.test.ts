/** An admin announces something to chosen roles, through the real server route. A stand-in plays Supabase. */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { BASE_URL, PASSWORD, SUPABASE_URL, USER_ID, openPage, session } from './app.ts';

interface Row {
  id: string;
  user_roles: Array<{ role: string; status: string }>;
  providers: Array<{ type: string }>;
}

const person = (n: number, roles: string[], types: string[] = [], status = 'verified'): Row => ({
  id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
  // Many people with a work role are pet owners as well
  user_roles: [{ role: 'owner', status: 'verified' }, ...roles.map((role) => ({ role, status }))],
  providers: types.map((type) => ({ type })),
});
const people: Record<string, Row> = {
  owner: person(1, []),
  vet: person(2, ['vet']),
  clinic: person(3, ['provider'], ['vet_clinic']),
  shop: person(4, ['provider'], ['pet_shop']),
  rescuer: person(5, ['rescuer']),
  waitingRescuer: person(6, ['rescuer'], [], 'pending'),
  shelter: person(7, ['shelter']),
  groomer: person(8, ['provider'], ['groomer']),
  vetAndRescuer: person(9, ['vet', 'rescuer']),
  superadmin: person(10, ['superadmin']),
};
const nameOf = (id: string) => Object.keys(people).find((name) => people[name]!.id === id)!;

let callerRoles: string[];
let notified: string[];
let audit: { recipients: number; roles: unknown } | null;

const supabase = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const { pathname, searchParams } = new URL(request.url ?? '/', SUPABASE_URL);
  const send = (json: unknown, status = 200) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(json));
  };

  if (pathname === '/auth/v1/user') {
    const signedIn = request.headers.authorization === `Bearer ${session.access_token}`;
    return signedIn ? send(session.user) : send({ code: 'bad_jwt', message: 'invalid' }, 403);
  }
  if (pathname === '/rest/v1/user_roles') {
    return send(callerRoles.map((role) => ({ user_id: USER_ID, role, status: 'verified' })));
  }
  if (pathname === '/rest/v1/profiles') {
    const after = searchParams.get('id') ?? '';
    if (after.startsWith('eq.')) return send({ account_status: 'active', is_blocked: false });
    return send(Object.values(people).filter(({ id }) => id > after.replace('gt.', '')));
  }
  if (pathname === '/rest/v1/notifications') {
    notified.push(...(JSON.parse(body) as Array<{ user_id: string }>).map((row) => nameOf(row.user_id)));
    return send(null, 201);
  }
  if (pathname === '/rest/v1/audit_logs') {
    audit = JSON.parse(body).new_data;
    return send(null, 201);
  }
  return send({ message: 'not found' }, 404);
});

async function announce(change: object = {}, token: string | null = session.access_token) {
  const response = await fetch(`${BASE_URL}/api/admin/announcements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ title_en: 'Update', body_en: 'Invented text', ...change }),
  });
  return { status: response.status, recipients: (await response.json()).recipients };
}

describe('Announcements', () => {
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
    callerRoles = ['admin'];
    notified = [];
    audit = null;
  });

  test('only people with a chosen role are told, each of them once', async () => {
    for (const [roles, expected] of [
      [['consumer'], ['owner', 'waitingRescuer']],
      [['doctor'], ['vet', 'clinic', 'vetAndRescuer']],
      [['vendor'], ['shop']],
      [['provider'], ['groomer']],
      [['shelter'], ['shelter']],
      [['admin'], ['superadmin']],
      [['doctor', 'rescuer'], ['vet', 'clinic', 'rescuer', 'vetAndRescuer']],
    ] as const) {
      notified = [];
      assert.deepEqual(await announce({ roles }), { status: 200, recipients: expected.length });
      assert.deepEqual(notified, expected, roles.join());
      assert.deepEqual(audit, { recipients: expected.length, complete: true, title_en: 'Update', roles });
    }
  });

  test('without a role everyone is told', async () => {
    assert.equal((await announce()).recipients, Object.keys(people).length);
    assert.deepEqual(notified, Object.keys(people));
  });

  test('a wrong choice of roles is not sent to everyone', async () => {
    for (const roles of [[], ['doctor', 'owner'], 'doctor', null]) {
      assert.equal((await announce({ roles })).status, 400);
    }
    assert.deepEqual(notified, []);
  });

  test('only an admin can announce', async () => {
    assert.equal((await announce({}, null)).status, 401);
    callerRoles = ['vet'];
    assert.equal((await announce()).status, 403);
    assert.deepEqual(notified, []);
  });

  test('the form sends to the ticked roles and names them before sending', async () => {
    const page = await openPage(browser, '/en/staff-login', { roles: [['admin', 'verified']] }, 360);
    await page.locator('input[type=email]').fill(session.user.email);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL((url) => !url.pathname.includes('staff-login'));
    await page.goto('/en/admin/announcements');

    await page.getByLabel('Title (English)').fill('Update');
    await page.getByLabel('Message (English)').fill('Invented text');
    const everyone = page.getByRole('checkbox', { name: 'Everyone' });
    const list = page.locator('#audience-list');
    const box = (name: string) => list.getByText(name, { exact: true });
    const open = page.getByRole('button', { name: /^Who gets it/ });
    assert.equal(await list.isVisible(), false);
    await open.click();
    await box('Everyone').click();
    await page.keyboard.press('Escape');
    assert.equal(await list.isVisible(), false);
    await page.getByRole('button', { name: 'Send to chosen roles' }).click();
    await page.getByText('Choose at least one role, or everyone.').waitFor();

    await open.click();
    await box('Everyone').click();
    await box('Doctor and clinic').click();
    assert.equal(await everyone.isChecked(), false);
    // A press anywhere else closes the list
    await page.getByRole('heading', { level: 1 }).click();
    assert.equal(await list.isVisible(), false);
    assert.match(await open.innerText(), /Doctor and clinic/);
    await page.getByRole('button', { name: 'Send to chosen roles' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Send this now to: Doctor and clinic?').waitFor();
    await dialog.getByRole('button', { name: 'Send to chosen roles' }).click();
    await page.getByText('Announcement sent to 3 users.').waitFor();
    assert.deepEqual(notified, ['vet', 'clinic', 'vetAndRescuer']);
    const [content, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(content! <= width!, 'the page scrolls sideways');
  });
});
