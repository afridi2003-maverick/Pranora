/** Buying from the shop without an account. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, PASSWORD, SUPABASE_URL, chooseRole, openPage } from './app.ts';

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
  const orders: Array<Record<string, any>> = [];
  const payments: Array<Record<string, unknown>> = [];
  await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) => route.fulfill({ headers, json: [PRODUCT] }));
  await page.route('**/api/shop/guest-order', (route) => {
    orders.push(route.request().postDataJSON());
    return route.fulfill(answer);
  });
  await page.route('**/api/payments/session', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { available: true } })
      : (payments.push(route.request().postDataJSON()), route.fulfill({ json: { gatewayUrl: `${BASE_URL}/en/terms?paid` } }))
  );
  await page.goto('/en/shop');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /View Cart/ }).click();
  await page.getByRole('button', { name: /Checkout/i }).click();
  await page.getByText('You can order without an account.').waitFor();
  return { page, orders, payments };
}

/** Goes through the details to the payment step. */
async function fillIn(page: Page, division: string, district: string) {
  await page.getByLabel('Your name *').fill('Test Person');
  await page.getByLabel('Mobile number *').fill('01712345678');
  await page.getByLabel('Division *').selectOption({ label: division });
  await page.getByLabel('District *').selectOption({ label: district });
  await page.getByLabel('Home address *').fill('House 1, Road 2');
  await page.getByLabel('Email *').fill('Guest@Example.com');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Deliver to').waitFor();
}

describe('Shop without an account', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  test('a visitor gives an address and email, orders, and is sent to pay the advance', async () => {
    const order = { order_id: 'x', order_code: 'PR-ORD-TEST', total: 560, payment_method: 'cash' };
    const { page, orders, payments } = await openCheckout(browser, { status: 200, json: { order } });
    assert.equal(await page.getByText('Online Payment', { exact: true }).count(), 0);
    // An empty form goes nowhere
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Enter your name').waitFor();
    await fillIn(page, 'Dhaka', 'Dhaka');
    assert.equal(orders.length, 0);
    await page.getByLabel('Nagad').check();
    await page.getByRole('button', { name: 'Pay ৳60 advance' }).click();
    await page.waitForURL('**/en/terms?paid');
    assert.equal(orders[0]!.email, 'guest@example.com');
    assert.equal(payments.length, 1);
    assert.equal(payments[0]!.advance, true);
    assert.equal(payments[0]!.method, 'nagad');
    assert.equal(payments[0]!.orderId, 'x');
    assert.equal(payments[0]!.clientRef, orders[0]!.client_ref);

    // After cancelling at the gateway the same person can try again
    await page.route('**/api/payments/result?*', (route) =>
      route.fulfill({
        json: { payment: { status: 'pending', amount: 60, method: 'nagad', purpose: 'advance', order_id: 'x', orders: { code: 'PR-ORD-TEST' } } },
      })
    );
    await page.goto('/en/checkout/callback?tran_id=PRN-ADV-1&result=cancelled');
    await page.getByRole('button', { name: 'Try payment again' }).click();
    await page.waitForURL('**/en/terms?paid');
    assert.deepEqual(payments[1], payments[0]);
    assert.equal(orders.length, 1);
    assert.equal(orders[0]!.payment_method, 'cash');
    assert.equal(orders[0]!.notes, 'Customer: Test Person');
    assert.equal('total' in orders[0]!, false);
    assert.equal(orders[0]!.delivery_fee, 60);
    assert.equal(orders[0]!.shipping_address, 'House 1, Road 2, District: Dhaka, Division: Dhaka (Inside Dhaka)');
  });

  test('a refused order says why, and the retry is the same order', async () => {
    const { page, orders } = await openCheckout(browser, { status: 409, json: { code: 'out_of_stock' } });
    // Outside Dhaka the advance is half of 500 + 120
    await fillIn(page, 'Dhaka', 'Gazipur');
    for (let i = 1; i <= 2; i++) {
      await page.getByRole('button', { name: 'Pay ৳310 advance' }).click();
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

describe('Shop while online payment is off', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  /** Opens the checkout with one product in the cart. */
  async function checkout(page: Page) {
    const orders: Array<Record<string, any>> = [];
    let payments = 0;
    await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) => route.fulfill({ headers, json: [PRODUCT] }));
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/create_shop_order`, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
      orders.push(route.request().postDataJSON());
      const json = { order_id: 'x', order_code: 'PR-ORD-CASH', total: 560, payment_method: 'cash' };
      return route.fulfill({ headers, json });
    });
    await page.route('**/api/payments/session', (route) => {
      if (route.request().method() !== 'GET') payments += 1;
      return route.fulfill({ json: { available: false } });
    });
    await page.goto('/en/shop');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: /View Cart/ }).click();
    await page.getByRole('button', { name: /Checkout/i }).click();
    return { orders, paid: () => payments };
  }

  test('a signed-in buyer orders with cash on delivery and pays no advance', async () => {
    const page = await openPage(browser, '/en/login?next=/en/terms', {}, 360);
    await chooseRole(page, '');
    await page.locator('#login-identifier').fill(`person-${crypto.randomUUID()}@example.test`);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(`${BASE_URL}/en/terms`);

    const { orders, paid } = await checkout(page);
    await page.getByLabel('Your name *').fill('Test Person');
    await page.getByLabel('Mobile number *').fill('01712345678');
    await page.getByLabel('Division *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('District *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('Home address *').fill('House 1, Road 2');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('No advance is needed right now.').waitFor();
    assert.equal(await page.getByText('Advance payment').count(), 0);
    assert.equal(await page.getByLabel('Nagad').count(), 0);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

    await page.getByRole('button', { name: 'Place Order' }).click();
    await page.getByText('Order Successful!').waitFor();
    await page.getByText('PR-ORD-CASH').first().waitFor();
    assert.equal(orders.length, 1);
    assert.equal(orders[0]!.p_payment_method, 'cash');
    assert.equal(paid(), 0);
  });

  test('a visitor is asked to sign in', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    const { orders } = await checkout(page);
    await page.getByText('Orders without an account are paused right now.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Next', exact: true }).isDisabled(), true);
    assert.equal(await page.getByText('You can order without an account.').count(), 0);
    await page.getByRole('link', { name: 'Have an account? Sign in' }).waitFor();
    assert.equal(orders.length, 0);
  });
});
