/** The admin's payouts, through the real server route. A small stand-in plays Supabase for it. */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, fillLogin, openPage, session } from './app.ts';

const PAYOUT_ID = 'cccccccc-0000-4000-8000-000000000001';
const SHOP_ID = 'bbbbbbbb-0000-4000-8000-000000000001';

let status: string;
let reference: string | null;
/** Set to make the database refuse, with this reason. */
let refusal: string | null;
/** What the business earned and was not sent yet. */
let owed: number;
let role: string;
let calls: Array<Record<string, unknown>>;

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
  if (pathname === '/rest/v1/provider_payouts') {
    return send([{ provider_id: SHOP_ID, net_amount: 12500, status }]);
  }
  if (pathname === '/rest/v1/rpc/get_provider_earnings_summary') {
    return send({ netEarnings: owed + 1000, paidOut: 1000 });
  }
  if (pathname === '/rest/v1/rpc/process_provider_payout') {
    const change = JSON.parse(body);
    calls.push(change);
    if (refusal) return send({ code: 'P0001', message: refusal }, 400);
    status = change.p_action;
    reference = change.p_reference;
    return send({ success: true });
  }
  return send({ message: 'not found' }, 404);
});

const post = (body: object, token = session.access_token) =>
  fetch(`${BASE_URL}/api/admin/payouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

async function openPayouts(browser: Browser, width = 1280): Promise<Page> {
  const path = '/en/admin/payouts';
  const page = await openPage(browser, `/en/login?next=${path}`, { roles: [['admin', 'verified']] }, width);
  await page.route(`${SUPABASE_URL}/rest/v1/provider_payouts*`, (route) => {
    const wanted = new URL(route.request().url()).searchParams.get('status') ?? '';
    const row = {
      id: PAYOUT_ID,
      provider_id: SHOP_ID,
      net_amount: 12500,
      status,
      payout_method: 'bkash',
      account_details: { accountNumber: '01700000000' },
      transaction_reference: reference,
      updated_at: '2026-12-21T10:00:00Z',
      processed_at: status === 'completed' ? '2026-12-22T10:00:00Z' : null,
      notes: null,
      created_at: '2026-12-20T10:00:00Z',
      providers: { name_en: 'Test Shop', name_bn: null },
    };
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: wanted.includes(status) ? [row] : [],
    });
  });
  await page.route('**/api/admin/accounts?*', (route) => {
    const balance = status === 'completed' ? 1950 : 14450;
    const account = { id: SHOP_ID, name_bn: null, name_en: 'Test Shop', type: 'pet_shop', balance };
    // Never asked for its money
    const quiet = { ...account, id: 'quiet', name_en: 'Quiet Clinic', type: 'vet_clinic', balance: 300 };
    const kind = new URL(route.request().url()).searchParams.get('kind');
    const accounts = kind === 'shop' ? [account] : kind === 'clinic' ? [quiet] : [account, quiet];
    const owed = accounts.reduce((sum, row) => sum + row.balance, 0);
    return route.fulfill({ json: { total: accounts.length, balance: owed, accounts } });
  });
  await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(`${BASE_URL}${path}`);
  return page;
}

const openRequests = (page: Page) => page.getByRole('button', { name: 'Withdraw requests' }).click();

async function accept(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Accept' }).click();
}

async function complete(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Money sent' }).click();
  const dialog = page.getByRole('dialog');
  const button = dialog.getByRole('button', { name: 'Money sent' });
  assert.ok(await button.isDisabled(), 'a transaction number is needed');
  await dialog.getByLabel(/Transaction number/).fill('TRX-1');
  await button.click();
}

describe('Payouts of the admin', () => {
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
    status = 'pending';
    reference = null;
    refusal = null;
    owed = 14450;
    role = 'admin';
    calls = [];
  });

  test('a request is accepted, then paid, and each list shows its own part', async () => {
    const page = await openPayouts(browser);
    const tabs = page.getByRole('group', { name: 'List' }).getByRole('button');
    assert.deepEqual(await tabs.allInnerTexts(), ['Due', 'Completed', 'Withdraw requests']);

    // The same amounts as on the accounts page, whatever the owner asked for
    const shop = page.getByRole('listitem').filter({ hasText: 'Test Shop' });
    const quiet = page.getByRole('listitem').filter({ hasText: 'Quiet Clinic' });
    await shop.getByText('14,450').waitFor();
    await quiet.waitFor();
    await page.getByText('14,750').waitFor();

    const who = page.getByRole('combobox', { name: 'Who to pay' });
    await who.click();
    assert.deepEqual(await page.getByRole('option').allInnerTexts(), ['All', 'Doctors', 'Shop owners']);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/payout-dropdown.png` });
    await page.getByRole('option', { name: 'Doctors' }).click();
    await shop.waitFor({ state: 'detached' });
    await quiet.waitFor();
    // By keyboard, and Escape changes nothing
    await who.press('ArrowDown');
    await who.press('ArrowDown');
    await who.press('Escape');
    assert.equal(await page.getByRole('option').count(), 0);
    assert.equal(await who.innerText(), 'Doctors');
    await who.press('Enter');
    await who.press('End');
    await who.press('Enter');
    await shop.waitFor();
    assert.equal(await quiet.count(), 0);

    await openRequests(page);
    const steps = shop.getByRole('list', { name: 'Steps of the withdrawal' });
    assert.match(await steps.innerText(), /Requested[\s\S]*Waiting to be accepted[\s\S]*Money not sent yet/);
    assert.equal(await page.getByRole('button', { name: 'Money sent' }).count(), 0);
    await accept(page);
    // This server has no email settings
    await page.getByText('Request accepted, but the email was not sent.').waitFor();
    await steps.getByText('Accepted', { exact: true }).waitFor();
    assert.match(await steps.locator('[aria-current=step]').innerText(), /Money not sent yet/);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/payout-requests.png` });

    await complete(page);
    await page.getByText('Payout completed, but the email was not sent.').waitFor();
    await page.getByText('There are no withdraw requests now.').waitFor();
    assert.deepEqual(calls, [
      { p_payout_id: PAYOUT_ID, p_action: 'processing', p_reference: null, p_notes: null },
      { p_payout_id: PAYOUT_ID, p_action: 'completed', p_reference: 'TRX-1', p_notes: null },
    ]);
    await page.getByRole('button', { name: 'Completed', exact: true }).click();
    await page.getByText('Transaction TRX-1').waitFor();
    assert.match(await steps.innerText(), /Requested[\s\S]*Accepted[\s\S]*Money sent/);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/payout-completed.png` });
    // What is left stays due
    await page.getByRole('button', { name: 'Due', exact: true }).click();
    await shop.getByText('1,950').waitFor();
  });

  test('says so when the emails went out', async () => {
    const page = await openPayouts(browser, 360);
    await page.route('**/api/admin/payouts', (route) => {
      status = route.request().postDataJSON().action;
      return route.fulfill({ json: { success: true, email: 'sent' } });
    });
    await openRequests(page);
    await accept(page);
    await page.getByText('Request accepted. The owner was emailed.').waitFor();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    assert.ok(extra <= 0, `${extra}px too wide`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/payout-360.png` });
    await complete(page);
    await page.getByText('Payout completed. The owner was emailed.').waitFor();
  });

  test('a request can be rejected', async () => {
    const page = await openPayouts(browser);
    await openRequests(page);
    await page.getByRole('button', { name: 'Reject' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Note (optional)').fill('Wrong number');
    await dialog.getByRole('button', { name: 'Reject' }).click();
    await page.getByText('The request was rejected.').waitFor();
    assert.equal(calls[0]!.p_action, 'rejected');
    assert.equal(calls[0]!.p_notes, 'Wrong number');
  });

  test('explains why a request cannot be accepted or completed', async () => {
    owed = 12000;
    const page = await openPayouts(browser);
    await openRequests(page);
    await accept(page);
    await page.getByText('They are no longer owed this much.').waitFor();
    assert.deepEqual(calls, [], 'nothing was accepted');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

    status = 'processing';
    await page.reload();
    await openRequests(page);
    refusal = `Payout ${PAYOUT_ID} is already finalized with status completed`;
    await complete(page);
    await page.getByText('This payout was already handled.').waitFor();
  });

  test('a request is accepted only once', async () => {
    const accepting = { payoutId: PAYOUT_ID, action: 'processing' };
    assert.equal((await post(accepting)).status, 200);
    assert.equal((await post(accepting)).status, 409);
    assert.equal(calls.length, 1);
  });

  for (const [who, type] of [
    ['doctor', 'vet_clinic'],
    ['shop owner', 'pet_shop'],
  ] as const) {
    test(`the ${who} sees the money arrive once the admin has sent it`, async () => {
      const path = '/en/provider/payouts';
      const page = await openPage(browser, `/en/login?next=${path}`, {
        roles: [['provider', 'verified']],
        businesses: [type],
      }, 360);
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      await page.route(`${SUPABASE_URL}/rest/v1/rpc/get_provider_earnings_summary`, (route) => {
        const sent = status === 'completed';
        return route.fulfill({
          headers,
          json: {
            grossEarnings: 20000,
            platformCommission: 1000,
            netEarnings: 19000,
            paidOut: sent ? 12500 : 0,
            pendingPayout: sent ? 0 : 12500,
            availableBalance: 6500,
            commissionRate: 0.05,
          },
        });
      });
      await page.route(`${SUPABASE_URL}/rest/v1/provider_payouts*`, (route) =>
        route.fulfill({
          headers,
          json: [
            {
              id: PAYOUT_ID,
              net_amount: 12500,
              status,
              payout_method: 'bkash',
              account_details: { accountNumber: '01700000000' },
              transaction_reference: reference,
              created_at: '2026-12-20T10:00:00Z',
            },
          ],
        })
      );
      await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
      await page.locator('form button[type=submit]').click();
      await page.waitForURL(`${BASE_URL}${path}`);
      const row = page.getByRole('listitem').filter({ hasText: '12,500' });
      await row.getByText('In review').waitFor();
      await page.getByText('You asked for ৳12,500').waitFor();

      assert.equal((await post({ payoutId: PAYOUT_ID, action: 'processing' })).status, 200);
      await page.reload();
      await row.getByText('On its way').waitFor();
      await row.getByText('Accepted', { exact: true }).waitFor();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/payout-owner-${type}.png` });

      const done = { payoutId: PAYOUT_ID, action: 'completed', reference: 'TRX-1' };
      assert.equal((await post(done)).status, 200);
      await page.reload();
      await row.getByText('Sent', { exact: true }).waitFor();
      await row.getByText('Money sent', { exact: true }).waitFor();
      await row.getByText('Reference TRX-1').waitFor();
      assert.equal(await page.getByText('You asked for').count(), 0);
    });
  }

  test('the server refuses strangers and half-filled requests before the database', async () => {
    const done = { payoutId: PAYOUT_ID, action: 'completed', reference: 'TRX-1' };
    assert.equal((await post(done, 'not-a-token')).status, 401);
    assert.equal((await post({ ...done, reference: ' ' })).status, 400);
    assert.equal((await post({ ...done, payoutId: 'x' })).status, 400);
    role = 'owner';
    assert.equal((await post(done)).status, 403);
    assert.deepEqual(calls, []);
  });
});
