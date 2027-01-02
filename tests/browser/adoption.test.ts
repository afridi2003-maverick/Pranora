/** Adoption listings and applications, and the lost and found board. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage } from './app.ts';

const id = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

const listing = (n: number, more: object = {}) => ({
  id: id(n),
  pet_id: id(9),
  posted_by: id(8),
  shelter_id: null,
  species: 'dog',
  age_months: 12,
  gender: 'male',
  title_bn: null,
  title_en: `Animal ${n}`,
  description_bn: null,
  description_en: null,
  photos: [],
  is_vaccinated: false,
  is_neutered: false,
  district_id: 18,
  upazila_id: null,
  status: 'available',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...more,
});

const application = {
  id: id(7),
  listing_id: id(1),
  applicant_id: USER_ID,
  home_type: 'own_flat',
  has_other_pets: false,
  experience: null,
  reason: 'A calm home',
  status: 'submitted',
  created_at: '2026-12-02T00:00:00Z',
};

/** Answers one table, and keeps what the page changes in it. */
async function answer(page: Page, table: string, rows: object[]): Promise<object[]> {
  const changes: object[] = [];
  await page.route(`${SUPABASE_URL}/rest/v1/${table}*`, async (route) => {
    const request = route.request();
    if (request.method() === 'PATCH') changes.push(request.postDataJSON());
    const one = (request.headers().accept ?? '').includes('vnd.pgrst.object');
    await route.fulfill({
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      },
      json: one ? rows[0] : rows,
    });
  });
  return changes;
}

describe('Adoption', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  /** A page of someone who signed in, before anything about adoption is loaded. */
  async function signedIn(): Promise<Page> {
    const page = await openPage(browser, '/en/login?next=/en/terms');
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/terms`);
    return page;
  }

  test('a link opens the listing it points at', async () => {
    const page = await signedIn();
    await answer(page, 'adoption_listings', [listing(1), listing(2)]);
    await page.goto(`/en/adoption?listingId=${id(2)}`);
    await page.getByRole('dialog').getByText('Animal 2').first().waitFor();

    await page.goto(`/en/adoption?listingId=${id(3)}`);
    await page.getByText('This listing is no longer shown').waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
  });

  test('an animal of unknown age is not shown as a baby', async () => {
    const page = await signedIn();
    await answer(page, 'adoption_listings', [listing(1, { age_months: null }), listing(2, { age_months: 3 })]);
    await page.goto('/en/adoption');
    const cards = page.getByRole('button', { name: 'View Details' });
    await cards.nth(1).waitFor();
    await page.getByLabel('Age', { exact: true }).selectOption('baby');
    await page.getByRole('heading', { name: 'Animal 1' }).waitFor({ state: 'detached' });
    assert.equal(await cards.count(), 1);
  });

  test('only an open listing of someone else can be applied for', async () => {
    const page = await signedIn();
    await answer(page, 'adoption_listings', [
      listing(1),
      listing(2, { posted_by: USER_ID }),
      listing(3, { status: 'reserved' }),
    ]);
    const apply = page.getByRole('dialog').getByRole('button', { name: 'Apply for Adoption' });
    await page.goto(`/en/adoption?listingId=${id(1)}`);
    await apply.waitFor();
    await page.goto(`/en/adoption?listingId=${id(2)}`);
    await page.getByText('This is your own listing.').waitFor();
    assert.equal(await apply.count(), 0);
    await page.goto(`/en/adoption?listingId=${id(3)}`);
    await page.getByText('This animal is no longer available for adoption.').waitFor();
    assert.equal(await apply.count(), 0);
  });

  test('someone who applied before is told so', async () => {
    const page = await signedIn();
    await answer(page, 'adoption_listings', [listing(1)]);
    await answer(page, 'adoption_applications', [{ ...application, status: 'withdrawn' }]);
    await page.goto(`/en/adoption/apply/${id(1)}`);
    await page.getByText('You have already applied for this animal.').waitFor();
    await page.getByRole('main').getByRole('link', { name: 'My Applications' }).last().waitFor();
  });

  test('an application is withdrawn only after a second yes', async () => {
    const page = await signedIn();
    await answer(page, 'adoption_listings', [listing(1)]);
    const changes = await answer(page, 'adoption_applications', [application]);
    await page.goto('/en/adoption/applications');
    await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Withdraw this application?').waitFor();
    assert.equal(changes.length, 0);
    await dialog.getByRole('button', { name: 'Withdraw', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(changes.length, 1);
    assert.equal((changes[0] as { status: string }).status, 'withdrawn');
  });

  test('a draft can be published and an open listing withdrawn', async () => {
    const page = await signedIn();
    const changes = await answer(page, 'adoption_listings', [
      listing(1, { posted_by: USER_ID, status: 'draft' }),
      listing(2, { posted_by: USER_ID, status: 'reserved' }),
    ]);
    await page.goto('/en/adoption/listings');
    const card = page.getByRole('listitem').filter({ hasText: 'Animal 1' });
    await card.getByRole('button', { name: 'Publish' }).click();
    await card.getByText('Available', { exact: true }).waitFor();
    await card.getByRole('button', { name: 'Withdraw Listing' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Withdraw Listing' }).click();
    await card.getByText('Withdrawn', { exact: true }).waitFor();
    assert.deepEqual(changes.map((change) => (change as { status: string }).status), ['available', 'withdrawn']);
    // The handover of an animal that was promised still needs its listing
    const promised = page.getByRole('listitem').filter({ hasText: 'Animal 2' });
    assert.equal(await promised.getByRole('button').count(), 0);
  });

  test('an owner closes the notice of a pet that was found', async () => {
    const page = await signedIn();
    await answer(page, 'animal_reports', [{ id: id(1), species: 'dog', created_at: '2026-12-21T04:30:00Z' }]);
    await answer(page, 'lost_found_sightings', []);
    const closed: unknown[] = [];
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/close_lost_notice`, (route) => {
      if (route.request().method() === 'POST') closed.push(route.request().postDataJSON());
      return route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: null,
      });
    });
    await page.goto('/en/rescue/lost-found/report');
    await page.getByRole('button', { name: 'I found my pet' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'I found my pet' }).click();
    await page.getByRole('heading', { name: 'My notices' }).waitFor({ state: 'detached' });
    assert.deepEqual(closed, [{ p_report_id: id(1) }]);
  });

  test('lost and found has every animal, the last seen time and a check of the message', async () => {
    const page = await signedIn();
    const row = (n: number, species: string) => ({
      id: id(n),
      kind: 'lost',
      species,
      description: `Lost ${species}`,
      photos: [],
      area_text: 'Mirpur',
      district_id: 18,
      upazila_id: null,
      last_seen_at: '2026-12-20T04:30:00Z',
      created_at: '2026-12-21T04:30:00Z',
    });
    await answer(page, 'lost_found_board', [row(1, 'dog'), row(2, 'goat')]);
    await page.goto('/en/rescue/lost-found');
    await page.getByText('Lost dog').waitFor();
    assert.equal(await page.getByText(/Last seen: Dec 20, 2026, 10:30/).count(), 2);
    // The two lists and the search share one row, and fit a phone
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 1280, height: 900 });
    const [type, species, search] = ['Report type', 'Species', 'Search by area or description'].map(
      (label) => page.getByLabel(label, { exact: true })
    );
    const bottoms = await Promise.all(
      [type!, species!, search!].map(async (field) => {
        const box = (await field.boundingBox())!;
        return Math.round(box.y + box.height);
      })
    );
    assert.equal(new Set(bottoms).size, 1, `one row: ${bottoms}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lost-wide.png` });
    await page.setViewportSize({ width: 360, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lost-360.png` });
    await page.setViewportSize(size);
    await type!.selectOption('found');
    await page.getByText('No Reports Found').waitFor();
    await type!.selectOption('lost');
    await species!.selectOption('goat');
    await page.getByText('Lost dog').waitFor({ state: 'detached' });

    await page.getByRole('button', { name: /Seen It/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').first().fill('ok');
    await dialog.getByRole('button', { name: 'Send Sighting' }).click();
    await dialog.getByText('Please write a little more.').waitFor();
    await dialog.getByRole('textbox').first().fill('Near the park');
    await dialog.getByRole('button', { name: 'Send Sighting' }).click();
    await dialog.getByText('Sighting Sent to Pet Reporter!').waitFor();
  });
});
