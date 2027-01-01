/** Visits at the clinic: the doctor accepts one, and the owner sees where to come. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage, type Person } from './app.ts';

const VET_ID = 'dddddddd-0000-4000-8000-000000000009';
const BOOKING_ID = 'dddddddd-0000-4000-8000-000000000001';
const CLINIC = {
  id: 'dddddddd-0000-4000-8000-000000000002',
  name_en: 'Test Clinic',
  name_bn: null,
  address_en: 'Road 2, Mirpur',
  address_bn: null,
  phone: '01700001234',
};

const booking = (status: string) => ({
  id: BOOKING_ID,
  code: 'PRN-TEST01',
  owner_id: USER_ID,
  pet_id: 'dddddddd-0000-4000-8000-000000000003',
  type: 'slot',
  status,
  starts_at: new Date(Date.now() + 86_400_000).toISOString(),
  serial_no: null,
  problem_note: 'Itchy ear',
  pet: { name: 'Rocky' },
  location: CLINIC,
});

describe('Visits at the clinic', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  async function signedIn(person: Person, tables: Record<string, (url: URL) => unknown[]>): Promise<Page> {
    const page = await openPage(browser, '/en/login?next=/en/terms', person);
    for (const [table, rows] of Object.entries(tables)) {
      await page.route(new RegExp(`^${SUPABASE_URL}/rest/v1/${table}(\\?|$)`), (route) => {
        if (route.request().method() === 'OPTIONS') return route.fallback();
        const answer = rows(new URL(route.request().url()));
        const one = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
        return route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: one ? answer[0] : answer,
        });
      });
    }
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/terms`);
    return page;
  }

  test('an accepted request moves on, and the server is asked to email the owner', async () => {
    let status = 'pending';
    const page = await signedIn(
      { roles: [['vet', 'verified']] },
      {
        vets: () => [{ id: VET_ID }],
        location_vets: () => [{ location: CLINIC }],
        provider_locations: () => [CLINIC],
        bookings: (url) =>
          url.searchParams.get('status')?.includes(status) ? [booking(status)] : [],
      }
    );
    const sent: unknown[] = [];
    let answer = { status: 409, json: { error: 'booking_changed' } as object };
    await page.route('**/api/bookings/accept', async (route) => {
      sent.push(route.request().postDataJSON());
      if (answer.status === 200) status = 'confirmed';
      await route.fulfill(answer);
    });
    await page.goto('/en/dashboard/doctor/offline');
    const card = page.getByRole('listitem').filter({ hasText: 'Rocky' });
    await card.getByText('Clinic: Test Clinic').waitFor();

    // A refusal leaves the request where it is
    await card.getByRole('button', { name: 'Accept' }).click();
    await page.getByText('That did not work. The booking has not changed.').first().waitFor();
    await card.waitFor();

    answer = { status: 200, json: { success: true, email: 'no_address' } };
    await card.getByRole('button', { name: 'Accept' }).click();
    await page.getByText('The owner has no email address, so please phone them.').waitFor();
    assert.deepEqual(sent, [{ bookingId: BOOKING_ID }, { bookingId: BOOKING_ID }]);
    await page.getByText('No offline requests are waiting for an answer.').waitFor();

    await page.getByRole('button', { name: 'View appointments' }).click();
    await card.getByRole('button', { name: 'Start visit' }).waitFor();

    // Visits in person have no prescription, also once they are finished
    status = 'completed';
    await page.getByRole('button', { name: 'Patient history' }).click();
    await card.waitFor();
    assert.equal(await page.locator('main').getByText(/prescription/i).count(), 0);
  });

  test('the owner sees the clinic only once the booking is accepted', async () => {
    let status = 'pending';
    const page = await signedIn({}, { bookings: () => [booking(status)] });
    await page.goto('/en/bookings');
    await page.getByText('PRN-TEST01').first().waitFor();
    assert.equal(await page.getByText('Come to this clinic').count(), 0);

    status = 'confirmed';
    await page.reload();
    await page.getByText('Come to this clinic').waitFor();
    await page.getByText('Road 2, Mirpur').waitFor();
    assert.equal(await page.locator('a[href="tel:01700001234"]').count(), 1);
  });
});
