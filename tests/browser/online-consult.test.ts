/** Online consultations: what the vet and the owner see around a payment, and cancelling. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage, type Person } from './app.ts';

const id = (n: number) => `cccccccc-0000-4000-8000-00000000000${n}`;
const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();

const consult = (n: number, more: object = {}) => ({
  id: id(n),
  vet_id: id(9),
  owner_user_id: USER_ID,
  pet_id: null,
  call_mode: 'video',
  chief_complaint: `Problem ${n}`,
  fee_bdt: 500,
  payment_status: 'pending',
  online_payment_until: null,
  transaction_id: null,
  scheduled_at: inMinutes(120),
  status: 'pending_payment',
  created_at: inMinutes(-60),
  pet: { name: `Pet ${n}` },
  vet: { full_name_en: `Dr ${n}`, full_name_bn: null },
  ...more,
});

/** Answers one address of the database, and keeps what the page sent there. */
async function answer(page: Page, path: string, json: unknown): Promise<unknown[]> {
  const sent: unknown[] = [];
  await page.route(new RegExp(`^${SUPABASE_URL}/rest/v1/${path}(\\?|$)`), async (route) => {
    const request = route.request();
    if (request.method() === 'POST') sent.push(request.postDataJSON());
    const one = (request.headers().accept ?? '').includes('vnd.pgrst.object');
    await route.fulfill({
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      },
      json: one && Array.isArray(json) ? json[0] : json,
    });
  });
  return sent;
}

describe('Online consultations', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  async function signedIn(person: Person = {}): Promise<Page> {
    const page = await openPage(browser, '/en/login?next=/en/terms', person);
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/terms`);
    return page;
  }

  test('the vet accepts only when no online payment is in progress', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'vets', [{ id: id(9) }]);
    await answer(page, 'online_consultations', [
      consult(1),
      consult(2, { online_payment_until: inMinutes(20) }),
      consult(3, { online_payment_until: inMinutes(-1) }),
    ]);
    const accepted = await answer(page, 'rpc/accept_consultation', null);
    await page.goto('/en/dashboard/doctor/online');

    const card = (n: number) => page.getByRole('listitem').filter({ hasText: `Problem ${n}` });
    await card(2).getByText('The owner is paying online.').waitFor();
    assert.equal(await card(2).getByRole('button', { name: 'Accept' }).count(), 0);
    assert.equal(await card(1).getByRole('button', { name: 'Accept' }).count(), 1);
    // Its payment was abandoned
    await card(3).getByRole('button', { name: 'Accept' }).click();
    await page.getByText('Consultation accepted').waitFor();
    assert.deepEqual(accepted, [{ p_consultation_id: id(3) }]);
  });

  test('a vet that owners cannot find is told how to turn it on', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'online_consultations', []);
    const turnOn = page.getByRole('link', { name: 'Turn on online consultations' });

    await answer(page, 'vets', [{ id: id(9), online_consult: false, consultation_fee: 500 }]);
    await page.goto('/en/dashboard/doctor/online');
    await turnOn.waitFor();
    assert.equal(await turnOn.getAttribute('href'), '/en/dashboard/doctor/profile');

    await answer(page, 'vets', [{ id: id(9), online_consult: true, consultation_fee: 500 }]);
    await page.reload();
    await page.getByText('Nobody has booked an online consultation with you yet.').waitFor();
    assert.equal(await turnOn.count(), 0);
  });

  test('the owner cancels, and is told about the refund of a paid one', async () => {
    const page = await signedIn();
    await answer(page, 'online_consultations', [
      consult(1, { status: 'confirmed', payment_status: 'paid' }),
      consult(2, { status: 'confirmed' }),
      consult(3, { status: 'confirmed', scheduled_at: inMinutes(-5) }),
    ]);
    const cancelled = await answer(page, 'rpc/cancel_online_consultation', true);
    await page.goto('/en/online-consult');

    // An accepted one is paid to the vet; one whose time has come can no longer be cancelled
    await page.getByText('Pay it directly to the vet').first().waitFor();
    const cancel = page.getByRole('button', { name: 'Cancel consultation' });
    assert.equal(await cancel.count(), 2);

    await cancel.first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('You paid the fee.').waitFor();
    await dialog.getByRole('button', { name: 'Cancel consultation' }).click();
    await page.getByText('Your refund request was sent.').waitFor();
    assert.deepEqual(cancelled, [{ p_consultation_id: id(1) }]);
  });

  test('money that came after the vet accepted is not called a confirmed payment', async () => {
    const page = await signedIn();
    await answer(page, 'payments', [
      { status: 'paid', refund_status: 'requested', amount: 500, method: 'card', booking_id: null, order_id: null, consultation_id: id(1) },
    ]);
    await page.goto('/en/checkout/callback?tran_id=PRN-ONL-1&result=success');
    await page.getByRole('heading', { name: 'Payment received, refund requested' }).waitFor();
    assert.equal(await page.getByText('Your payment is confirmed').count(), 0);
  });
});
