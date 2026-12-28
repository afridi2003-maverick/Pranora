/** Finding products for one kind of animal. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser } from 'playwright-core';
import { MOCK_SHOP_PRODUCTS } from '../../packages/api/src/shop/index.ts';
import { SHOP_ANIMALS } from '../../packages/validation/src/shop.ts';
import en from '../../packages/i18n/locales/en/pets.json' with { type: 'json' };
import { SUPABASE_URL, openPage } from './app.ts';

describe('Shop animals', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('each animal shows only its own products', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: MOCK_SHOP_PRODUCTS,
      })
    );
    await page.goto('/en/shop');
    const cards = page.getByRole('button', { name: 'Add', exact: true });
    await cards.first().waitFor();
    assert.equal(await cards.count(), MOCK_SHOP_PRODUCTS.length);
    for (const animal of SHOP_ANIMALS) {
      await page.getByRole('button', { name: en.species[animal], exact: true }).click();
      const expected = MOCK_SHOP_PRODUCTS.filter((product) => product.species.includes(animal));
      assert.ok(expected.length > 0, animal);
      assert.equal(await cards.count(), expected.length, animal);
    }
  });
});
