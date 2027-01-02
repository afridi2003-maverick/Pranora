/** A new case tells a rescuer enough to decide, without the exact place or the phone number. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, USER_ID, fillLogin, openPage } from './app.ts';

const id = (n: number) => `cccccccc-0000-4000-8000-00000000000${n}`;
const PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

describe('A new rescue case', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  for (const width of [360, 1280]) {
    test(`shows its details at ${width} px`, async () => {
      const page = await openPage(
        browser,
        '/en/login?next=/en/dashboard/rescuer',
        { roles: [['rescuer', 'verified']] },
        width
      );
      const created_at = '2026-12-30T14:28:00Z';
      await page.route(`${SUPABASE_URL}/rest/v1/rescue_assignments*`, (route) =>
        route.fulfill({
          headers,
          json: [
            {
              id: id(1),
              case_id: id(2),
              rescuer_id: USER_ID,
              status: 'offered',
              created_at,
              rescue_case: { id: id(2), report_id: id(3), status: 'assigned', created_at, report: null },
            },
          ],
        })
      );
      await page.route(`${SUPABASE_URL}/rest/v1/rpc/my_rescue_offer_previews`, (route) =>
        route.fulfill({
          headers,
          json: [
            {
              assignment_id: id(1),
              report_id: id(3),
              kind: 'abandoned',
              species: 'cat',
              urgency: 'medium',
              description: 'Thin, hides under a shop',
              photos: [PHOTO, `${PHOTO}#2`],
              area_text: 'Mirpur 10',
              upazila_id: null,
              district_id: 18,
              status: 'assigned',
              last_seen_at: '2026-12-30T13:00:00Z',
              created_at,
              updated_at: created_at,
              approx_lat: 23.77,
              approx_lng: 90.39,
            },
          ],
        })
      );
      await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
      await page.locator('form button[type=submit]').click();
      await page.waitForURL(`${BASE_URL}/en/dashboard/rescuer`);

      const card = page.getByRole('listitem').filter({ hasText: 'Mirpur 10' });
      for (const text of [
        'Someone left the animal behind. It needs a safe place.',
        'Medium, best to go today.',
        'Dhaka',
        'Thin, hides under a shop',
      ]) {
        await card.getByText(text, { exact: true }).waitFor();
      }
      await card.getByText('Last seen', { exact: true }).waitFor();
      await card.getByAltText('Photo 2 of the animal').waitFor();
      const map = await card.getByRole('link', { name: 'See the rough area on a map' }).getAttribute('href');
      assert.equal(new URL(map!).searchParams.get('query'), '23.77,90.39');
      assert.equal(await card.locator('a[href^="tel:"]').count(), 0);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        )
      );
      if (process.env.SHOTS) {
        await card.screenshot({ path: `${process.env.SHOTS}/rescue-offer-${width}.png` });
      }
    });
  }
});
