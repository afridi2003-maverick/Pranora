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
    browser = await chromium.launch({
      channel: 'chrome',
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    });
  });
  after(() => browser?.close());

  async function signedIn(person: Person = {}): Promise<Page> {
    const page = await openPage(browser, '/en/login?next=/en/terms', person);
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/terms`);
    return page;
  }

  test('only paid requests reach the vet, who accepts them', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'vets', [{ id: id(9) }]);
    await answer(page, 'online_consultations', [
      consult(1, { payment_status: 'paid' }),
      consult(2, { payment_status: 'paid', scheduled_at: inMinutes(-45) }),
    ]);
    const asked = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        url.pathname.endsWith('/online_consultations') &&
        url.searchParams.get('or') ===
          '(status.neq.pending_payment,payment_status.eq.paid,fee_bdt.eq.0)'
      );
    });
    const accepted: unknown[] = [];
    await page.route('**/api/consultations/accept', async (route) => {
      accepted.push(route.request().postDataJSON());
      await route.fulfill(
        accepted.length === 1
          ? { status: 409, json: { error: 'consult_not_paid' } }
          : { json: { success: true, email: 'sent' } }
      );
    });
    await page.goto('/en/dashboard/doctor/online');
    await asked;

    const card = (n: number) => page.getByRole('listitem').filter({ hasText: `Problem ${n}` });
    await card(1).getByText('paid ৳500 in advance').waitFor();
    // Too late to accept, but declining still sends the fee back
    await card(2).getByText('Its time has passed.').waitFor();
    assert.equal(await card(2).getByRole('button', { name: 'Accept' }).count(), 0);
    assert.equal(await card(2).getByRole('button', { name: 'Decline' }).count(), 1);
    await card(1).getByRole('button', { name: 'Accept' }).click();
    await page.getByText('The owner has not paid the advance yet.').waitFor();
    await card(1).getByRole('button', { name: 'Accept' }).click();
    await page.getByText('The owner was emailed the time and the link to join.').waitFor();
    assert.deepEqual(accepted, [{ consultationId: id(1) }, { consultationId: id(1) }]);
  });

  test('the owner pays the fee in advance, and then waits for the vet', async () => {
    const page = await signedIn();
    let available = true;
    const paid: unknown[] = [];
    await page.route('**/api/payments/session', async (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { available } });
      paid.push(route.request().postDataJSON());
      await route.fulfill({ json: { gatewayUrl: '/en/terms?gateway' } });
    });
    const startsAt = inMinutes(180);
    await answer(page, 'vets', [
      { id: id(9), full_name_en: 'Dr One', full_name_bn: null, specialization: null, consultation_fee: 500 },
    ]);
    await answer(page, 'pets', [{ id: id(7), name: 'Moti', species: 'dog', owner_id: USER_ID }]);
    await answer(page, 'rpc/online_consult_slots', [{ starts_at: startsAt, is_available: true }]);
    const asked = await answer(page, 'rpc/create_online_consultation', consult(4, { scheduled_at: startsAt }));
    await answer(page, 'online_consultations', [
      consult(1),
      consult(2, { payment_status: 'paid' }),
      consult(3, { payment_status: 'paid', scheduled_at: inMinutes(-90) }),
    ]);
    await page.goto('/en/online-consult');
    await page.getByText('Advance not paid').waitFor();
    await page.getByRole('button', { name: 'Pay ৳500 in advance' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Pay ৳500 in advance' }).count(), 1);
    await page.getByText("Waiting for the vet's answer.").waitFor();
    await page.getByText('The vet did not answer.').waitFor();

    await page.getByLabel('Pet Symptoms / Chief Complaint').fill('Not eating');
    await page.getByRole('button', { name: /\d:\d\d/ }).first().click();
    await page.getByRole('button', { name: 'Pay ৳500 and request' }).click();
    await page.waitForURL(/\/en\/terms\?gateway/);
    assert.equal(asked.length, 1);
    assert.deepEqual(paid, [{ consultationId: id(4), method: 'card', locale: 'en' }]);

    // Without a gateway nobody can ask, because nobody could pay
    available = false;
    await page.goto('/en/online-consult');
    await page.getByText('Online payment is off right now').first().waitFor();
    assert.equal(await page.getByRole('button', { name: 'Pay ৳500 and request' }).isDisabled(), true);
  });

  test('a request moves from requested to appointments to the patient history', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'vets', [{ id: id(9) }]);
    const asked: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith('/online_consultations'))
        asked.push(url.searchParams.get('status') ?? url.searchParams.get('or') ?? '');
    });
    await answer(page, 'online_consultations', []);
    await page.goto('/en/dashboard/doctor/online');
    await page.getByText('No online requests are waiting for an answer.').waitFor();
    for (const [tab, empty, statuses] of [
      ['View appointments', 'No accepted online appointments.', /confirmed.*in_call/],
      ['Patient history', 'Patients appear here once their visit is finished.', /^\(status\.in\.\(completed\),owner_absent_at\.not\.is\.null\)$/],
    ] as const) {
      await page.getByRole('button', { name: tab }).click();
      await page.getByText(empty).waitFor();
      assert.match(asked.at(-1)!, statuses);
    }
  });

  test('the vet closes a call the owner never joined, but not before 15 minutes', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'vets', [{ id: id(9) }]);
    await answer(page, 'online_consultations', [
      consult(1, { status: 'confirmed', scheduled_at: inMinutes(-20) }),
      consult(2, { status: 'confirmed', scheduled_at: inMinutes(-5) }),
    ]);
    const closed = await answer(page, 'rpc/mark_consult_owner_absent', false);
    await page.goto('/en/dashboard/doctor/online');
    await page.getByRole('button', { name: 'View appointments' }).click();
    const card = (n: number) => page.getByRole('listitem').filter({ hasText: `Problem ${n}` });
    await card(1).getByRole('button', { name: 'Patient did not come' }).click();
    assert.equal(await card(2).getByRole('button', { name: 'Patient did not come' }).count(), 0);
    await page.getByRole('dialog').getByRole('button', { name: 'Patient did not come' }).click();
    await page.getByText('Closed. The owner did not join.').waitFor();
    assert.deepEqual(closed, [{ p_consultation_id: id(1) }]);
  });

  test('the vet writes the prescription in the call, and it is saved with that consultation', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    const pet = { id: id(7), name: 'Moti', species: 'dog' };
    await answer(page, 'vets', [{ id: id(9), full_name_en: 'Dr One' }]);
    await answer(page, 'pets', [pet]);
    await answer(page, 'online_consultations', [consult(1, { status: 'in_call', pet_id: pet.id, pet })]);
    const call = { role: 'vet', callType: 'video', scheduledAt: inMinutes(0), ownerName: 'Rina', petName: 'Moti', state: 'open' };
    await answer(page, 'rpc/get_call_info', call);
    await answer(page, 'rpc/join_call', { ...call, sessionId: id(8) });
    await answer(page, 'rpc/touch_call', null);
    await answer(page, 'rpc/leave_call', null);
    const records = await answer(page, 'medical_records', { id: id(6), pet_id: pet.id });
    const medicines = await answer(page, 'prescriptions', null);
    await page.route('**/api/calls/ice', (route) => route.fulfill({ json: { iceServers: [] } }));
    // The line to the other person is not part of this test
    await page.routeWebSocket(/realtime/, () => {});

    await page.goto(`/en/calls/room?consult=${id(1)}`);
    await page.getByRole('button', { name: 'Join call' }).click();
    await page.getByRole('heading', { name: 'Prescription for Moti' }).waitFor();
    await page.getByLabel('Diagnosis').fill('Upset stomach');
    await page.getByLabel('Medicine Name').fill('ORS');
    await page.getByLabel('Dosage').fill('1 sachet');
    await page.getByRole('button', { name: 'Issue Prescription' }).click();
    await page.getByText('can no longer be changed').waitFor();
    const [record] = records as { consultation_id: string; booking_id: null; pet_id: string }[];
    assert.equal(record!.consultation_id, id(1));
    assert.equal(record!.booking_id, null);
    assert.equal(record!.pet_id, pet.id);
    assert.equal((medicines[0] as { medicine: string }[])[0]!.medicine, 'ORS');
  });

  test('the patient history shows the prescription, and no way to write one later', async () => {
    const page = await signedIn({ roles: [['vet', 'verified']] });
    await answer(page, 'vets', [{ id: id(9) }]);
    const record = { id: id(6), diagnosis: 'Upset stomach', findings: null, notes: null };
    await answer(page, 'online_consultations', [
      consult(1, {
        status: 'completed',
        pet_id: id(7),
        records: [{ ...record, prescriptions: [{ id: id(5), medicine: 'ORS', dosage: '1 sachet', duration_days: 3 }] }],
      }),
      consult(2, { status: 'completed', pet_id: id(7), records: [{ ...record, prescriptions: [] }] }),
    ]);
    await page.goto('/en/dashboard/doctor/online');
    await page.getByRole('button', { name: 'Patient history' }).click();
    const card = (n: number) => page.getByRole('listitem').filter({ hasText: `Problem ${n}` });
    await card(1).getByText('ORS · 1 sachet · 3 days').waitFor();
    await card(1).getByText('Pet 1', { exact: true }).waitFor();
    await card(2).getByText('No prescription was written in this call.').waitFor();
    assert.equal(await page.locator('main').getByRole('link', { name: /Write prescription/ }).count(), 0);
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
    await page.getByText('No online requests are waiting for an answer.').waitFor();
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
