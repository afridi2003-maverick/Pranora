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
      await page.getByLabel('Animal', { exact: true }).selectOption({ label: en.species[animal] });
      const expected = MOCK_SHOP_PRODUCTS.filter((product) => product.species.includes(animal));
      assert.ok(expected.length > 0, animal);
      assert.equal(await cards.count(), expected.length, animal);
    }
    // Both filters together, side by side also on a phone
    await page.getByLabel('Animal', { exact: true }).selectOption({ label: en.species.cat });
    await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Toys' });
    const toys = MOCK_SHOP_PRODUCTS.filter((product) => product.species.includes('cat') && product.category === 'toys');
    assert.equal(await cards.count(), toys.length);
    const [animalBox, categoryBox] = await Promise.all(
      ['Animal', 'Category'].map((name) => page.getByLabel(name, { exact: true }).boundingBox())
    );
    assert.equal(animalBox!.y, categoryBox!.y);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  });

  test('the AI button is not in the shop or on the tracking page', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    const chat = page.locator('a.fixed[href="/en/assistant"]');
    await chat.waitFor();
    for (const path of ['/en/shop', '/en/shop/track']) {
      await page.goto(path);
      await page.locator('h1').waitFor();
      assert.equal(await chat.count(), 0, path);
    }
  });

  test('an empty shop shows marked samples that nobody can buy', async () => {
    const page = await openPage(browser, '/en/shop', {}, 360);
    await page.getByRole('note').getByText(/sample products and cannot be ordered/).waitFor();
    assert.equal(await page.getByText('Sample', { exact: true }).count(), MOCK_SHOP_PRODUCTS.length);
    assert.equal(await page.getByRole('button', { name: 'Add', exact: true }).count(), 0);
    await page.getByRole('button', { name: MOCK_SHOP_PRODUCTS[0]!.name_en }).click();
    const details = page.getByRole('dialog');
    await details.getByText('Sample', { exact: true }).waitFor();
    assert.equal(await details.getByRole('button', { name: 'Add to cart' }).count(), 0);
  });

  test('a shop that could not be loaded shows an error, not samples', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) =>
      route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { message: 'no' } })
    );
    await page.goto('/en/shop');
    await page.locator('main [role=alert]').waitFor();
    assert.equal(await page.getByText('Sample', { exact: true }).count(), 0);
  });

  test('a click on a product opens its details, and it can be bought there', async () => {
    const product = MOCK_SHOP_PRODUCTS.find((row) => row.requires_prescription)!;
    const page = await openPage(browser, '/en/terms', {}, 360);
    await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        json: [product],
      })
    );
    await page.goto('/en/shop');
    const photo = page.getByRole('img', { name: product.name_en });
    await photo.waitFor();
    // The mouse itself, because the photo lies under the button that covers the card
    await photo.evaluate((image) => image.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const box = (await photo.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const details = page.getByRole('dialog', { name: product.name_en });
    await details.getByText(product.description_en!).waitFor();
    await details.getByText(/prescription is needed/).waitFor();
    await details.getByRole('button', { name: 'Add to cart' }).click();
    await details.getByRole('button', { name: '1 in cart' }).waitFor();
    await page.keyboard.press('Escape');
    await details.waitFor({ state: 'detached' });
    // The buy button on the card adds without opening the details
    await page.getByRole('button', { name: /In Cart/ }).click();
    await page.getByRole('button', { name: /In Cart \(2\)/ }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
  });
});
