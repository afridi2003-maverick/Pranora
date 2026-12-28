/** Buying from the shop without an account. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, openPage } from './app.ts';

const SHOP = 'bbbbbbbb-0000-4000-8000-000000000001';
const PRODUCT = {
  id: 'cccccccc-0000-4000-8000-000000000001',
  provider_id: SHOP,
  name_bn: 'বিড়ালের খাবার',
  name_en: 'Cat food',
  description_bn: null,
  description_en: null,
  category: 'food',
  species: ['cat'],
  price: 500,
  sale_price: null,
  stock: 5,
  images: [],
  requires_prescription: false,
  is_active: true,
};
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

/** Opens the shop as a visitor and goes to the checkout with one product. */
async function openCheckout(browser: Browser, answer: { status: number; json: object }) {
  const page = await openPage(browser, '/en/terms', {}, 360);
  const orders: Array<Record<string, unknown>> = [];
  await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) => route.fulfill({ headers, json: [PRODUCT] }));
  await page.route('**/api/shop/guest-order', (route) => {
    orders.push(route.request().postDataJSON());
    return route.fulfill(answer);
  });
  await page.goto('/en/shop');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /View Cart/ }).click();
  await page.getByRole('button', { name: /Checkout/i }).click();
  await page.getByText('You can order without an account.').waitFor();
  return { page, orders };
}

async function fillIn(page: Page) {
  await page.locator('#checkout-modal-1').fill('Test Person');
  await page.locator('#checkout-modal-2').fill('01712345678');
  await page.locator('#checkout-modal-3').fill('House 1, Road 2');
}

describe('Shop without an account', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('a visitor places a cash order and gets its number', async () => {
    const order = { order_id: 'x', order_code: 'PR-ORD-TEST', total: 560, payment_method: 'cash' };
    const { page, orders } = await openCheckout(browser, { status: 200, json: { order } });
    assert.equal(await page.getByText('Online Payment').count(), 0);
    await fillIn(page);
    await page.getByRole('button', { name: /Place Order/ }).click();
    await page.getByText('PR-ORD-TEST').waitFor();
    await page.getByText('Write down the order number.').waitFor();
    assert.equal(orders.length, 1);
    assert.equal(orders[0]!.payment_method, 'cash');
    assert.equal(orders[0]!.notes, 'Customer: Test Person');
    assert.equal('total' in orders[0]!, false);
  });

  test('a refused order says why, and the retry is the same order', async () => {
    const { page, orders } = await openCheckout(browser, { status: 409, json: { code: 'out_of_stock' } });
    await fillIn(page);
    for (let i = 1; i <= 2; i++) {
      await page.getByRole('button', { name: /Place Order/ }).click();
      await page.getByText('Something in your cart is out of stock.').waitFor();
      while (orders.length < i) await page.waitForTimeout(50);
    }
    assert.equal(orders[0]!.client_ref, orders[1]!.client_ref);
  });

  test('the list of orders still needs an account', async () => {
    const page = await openPage(browser, '/en/shop/orders');
    await page.waitForURL(`${BASE_URL}/en/login**`);
  });
});
