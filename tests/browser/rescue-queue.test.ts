/** Admins accept rescue reports and follow them. A small stand-in plays Supabase for the server route. */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage, session } from './app.ts';

const id = (n: number) => `cccccccc-0000-4000-8000-00000000000${n}`;
const REPORT_ID = id(1);
const CASE_ID = id(2);
const RESCUER_ID = id(3);

const RESCUE_CALLS = ['review_animal_report', 'nearby_rescuers', 'assign_rescuer', 'notify'];

let role: string;
/** Whether a free rescuer covers the place. */
let isCovered: boolean;
let calls: Array<[name: string, values: Record<string, unknown>]>;

const supabase = http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const { pathname } = new URL(request.url ?? '/', SUPABASE_URL);
  const send = (json: unknown, code = 200) => {
    response.writeHead(code, { 'content-type': 'application/json' });
    response.end(JSON.stringify(json));
  };
  if (pathname === '/auth/v1/user') {
    const signedIn = request.headers.authorization === `Bearer ${session.access_token}`;
    return signedIn ? send(session.user) : send({ code: 'bad_jwt', message: 'invalid' }, 403);
  }
  if (pathname === '/rest/v1/user_roles') return send([{ role }]);
  if (pathname === '/rest/v1/profiles') return send([{ account_status: 'active', is_blocked: false }]);
  if (pathname === '/rest/v1/animal_reports') return send({ lat: 23.8, lng: 90.4, species: 'dog' });
  const name = pathname.replace('/rest/v1/rpc/', '');
  if (!RESCUE_CALLS.includes(name)) return send({ message: 'not found' }, 404);
  calls.push([name, JSON.parse(body || '{}')]);
  if (name === 'review_animal_report') return send(JSON.parse(body).p_accept ? CASE_ID : null);
  if (name === 'nearby_rescuers') return send(isCovered ? [{ rescuer_id: RESCUER_ID }] : []);
  if (name === 'assign_rescuer') return send(id(4));
  return send({ success: true });
});

const post = (body: object, token = session.access_token) =>
  fetch(`${BASE_URL}/api/admin/rescue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

const report = {
  id: REPORT_ID,
  reporter_id: USER_ID,
  kind: 'injured',
  species: 'dog',
  urgency: 'high',
  description: 'Dog with a hurt leg',
  photos: [],
  area_text: 'Mirpur 10',
  status: 'submitted',
  created_at: '2027-01-02T04:00:00Z',
  lat: 23.8,
  lng: 90.4,
};
const waitingOffer = {
  status: 'offered',
  decline_reason: null,
  created_at: '2027-01-02T05:00:00Z',
  responded_at: null,
  rescuer: { full_name: 'Test Rescuer', phone: null },
};

async function openAsAdmin(
  browser: Browser,
  path: string,
  { width = 1280, offer = waitingOffer as object, caseStatus = 'assigned' } = {}
): Promise<Page> {
  const page = await openPage(browser, `/en/login?next=${path}`, { roles: [['admin', 'verified']] }, width);
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  };
  const isAccepted = () => calls.some(([name]) => name === 'review_animal_report');
  await page.route(`${SUPABASE_URL}/rest/v1/animal_reports*`, (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ headers, status: 201, json: report });
    return route.fulfill({ headers, json: isAccepted() ? [] : [{ ...report, cases: null }] });
  });
  await page.route(`${SUPABASE_URL}/rest/v1/rescue_cases*`, (route) =>
    route.fulfill({
      headers,
      json: isAccepted()
        ? [{ id: CASE_ID, status: caseStatus, outcome: null, updated_at: report.created_at, report, offers: [offer] }]
        : [],
    })
  );
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}${path}`);
  return page;
}

async function choose(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

describe('Rescue queue of the admin', () => {
  let browser: Browser;
  before(async () => {
    await new Promise<void>((resolve) => supabase.listen(Number(new URL(SUPABASE_URL).port), resolve));
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(async () => {
    await browser?.close();
    supabase.closeAllConnections();
    await new Promise((resolve) => supabase.close(resolve));
  });
  beforeEach(() => {
    role = 'admin';
    isCovered = true;
    calls = [];
  });

  test('an accepted report goes to the nearest rescuer and can be followed', async () => {
    const page = await openAsAdmin(browser, '/en/admin/rescue-queue');
    await page.getByText('Dog with a hurt leg').waitFor();
    await choose(page, 'Urgency', 'Low');
    await page.getByText('Nothing matches these choices').waitFor();
    await choose(page, 'Urgency', 'All');

    await page.getByRole('button', { name: 'Accept', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Accept' }).click();
    await page.getByText('No reports are waiting').waitFor();
    assert.deepEqual(
      calls.map(([name]) => name),
      RESCUE_CALLS
    );
    assert.equal(calls[2]![1].p_rescuer_id, RESCUER_ID);
    assert.ok(!JSON.stringify(calls[3]).includes('Mirpur'), 'the notice does not tell the place');

    await page.getByRole('button', { name: 'Accepted', exact: true }).click();
    const item = page.getByRole('listitem').filter({ hasText: 'Dog with a hurt leg' });
    await item.getByText("Waiting for the rescuer's answer").waitFor();
    await item.getByText('Test Rescuer').waitFor();
    assert.equal(await page.locator('h1').count(), 1);
    // An admin is not asked to confirm an email
    assert.equal(await page.locator('header a[href="/en/verify-email"]:visible').count(), 0);
    if (process.env.SHOTS) await page.waitForTimeout(1500);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/accepted-1280.png` });
  });

  test('a declined case tells why and asks for another rescuer, also on a small phone', async () => {
    calls.push(['review_animal_report', {}]);
    const page = await openAsAdmin(browser, '/en/admin/rescue-queue', {
      width: 360,
      caseStatus: 'under_review',
      offer: { ...waitingOffer, status: 'declined', decline_reason: 'Too far.' },
    });
    await page.getByRole('button', { name: 'Accepted', exact: true }).click();
    await page.getByText('Test Rescuer declined: Too far.').waitFor();
    await page.getByRole('button', { name: 'Choose another rescuer' }).waitFor();
    if (process.env.SHOTS) await page.waitForTimeout(1500);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/accepted-360.png` });
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    assert.equal(sideways, false);
  });

  test('the server accepts without a rescuer nearby, and lets an admin choose one', async () => {
    isCovered = false;
    assert.deepEqual(await (await post({ reportId: REPORT_ID, accept: true })).json(), { sent: false });
    assert.ok(!calls.some(([name]) => name === 'assign_rescuer'));
    assert.deepEqual(await (await post({ caseId: CASE_ID, rescuerId: RESCUER_ID })).json(), { sent: true });

    calls = [];
    await post({ reportId: REPORT_ID, accept: false });
    assert.deepEqual(calls.map(([name]) => name), ['review_animal_report'], 'nobody is sent');
  });

  test('only admins may decide', async () => {
    assert.equal((await post({ reportId: REPORT_ID, accept: true }, 'wrong')).status, 401);
    assert.equal((await post({ reportId: 'not-an-id', accept: true })).status, 400);
    role = 'rescuer';
    assert.equal((await post({ reportId: REPORT_ID, accept: true })).status, 403);
    assert.deepEqual(calls, []);
  });

  test("an admin's own report is accepted at once", async () => {
    const page = await openAsAdmin(browser, '/en/rescue/report');
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 23.8, longitude: 90.4 });
    await page.locator('form').getByRole('button', { name: /current location|my location/i }).click();
    await page.locator('form textarea').first().fill('Dog with a hurt leg, near the road');
    await page.locator('form button[type=submit]').click();
    await page.getByText('Report Submitted Successfully').waitFor();
    assert.deepEqual(calls[0], ['review_animal_report', { p_report_id: REPORT_ID, p_accept: true, p_shelter_id: null }]);
    assert.ok(calls.some(([name]) => name === 'assign_rescuer'));
  });

  test('the timeline of a closed case ends with its closing', async () => {
    const page = await openAsAdmin(browser, '/en/admin/rescue-queue');
    const closed = {
      id: CASE_ID,
      report_id: REPORT_ID,
      status: 'closed',
      outcome: 'treated',
      outcome_note: 'Wound cleaned',
      closed_at: '2027-01-02T09:00:00Z',
      report: { ...report, status: 'closed', location: '0101000020E6100000AD7A' },
    };
    const arrived = {
      id: id(5),
      case_id: CASE_ID,
      status: 'rescue_in_progress',
      note: 'I have arrived',
      photos: [],
      created_at: '2027-01-02T08:00:00Z',
    };
    const headers = { 'access-control-allow-origin': '*' };
    await page.route(`${SUPABASE_URL}/rest/v1/rescue_cases*`, (route) => {
      const isOne = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
      return route.fulfill({ headers, json: isOne ? closed : [closed] });
    });
    await page.route(`${SUPABASE_URL}/rest/v1/rescue_case_updates*`, (route) =>
      route.fulfill({ headers, json: [arrived] })
    );
    await page.goto(`/en/rescue/cases/${CASE_ID}`);
    await page.getByText('I have arrived').waitFor();
    await page.getByText('Treated: Wound cleaned').waitFor();
    assert.equal(await page.getByText('0101000020E6').count(), 0, 'no raw place from the database');
    assert.equal(await page.getByRole('link', { name: 'See the exact place' }).count(), 1);
    if (process.env.SHOTS) await page.waitForTimeout(1500);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/case.png`, fullPage: true });
  });
});
