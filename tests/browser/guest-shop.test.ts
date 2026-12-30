/** Buying from the shop without an account: ordering, approving and tracking. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, SUPABASE_URL, fillLogin, openPage, session } from './app.ts';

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
/** What the tracking route returns: nothing about the buyer. */
const TRACKED = {
  id: 'dddddddd-0000-4000-8000-000000000009',
  code: 'PR-ORD-261230-AB12CD34',
  status: 'shipped',
  delivery_fee: 60,
  total: 560,
  payment_method: 'cash',
  payment_status: 'pending',
  advance_amount: 0,
  advance_paid_at: null,
  created_at: '2026-12-30T00:00:00Z',
  items: [{ id: 'i1', quantity: 1, unit_price: 500, product: { name_bn: 'বিড়ালের খাবার', name_en: 'Cat food' } }],
};
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

/** Puts one product in the cart and presses the order button. */
async function orderOne(page: Page) {
  await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) => route.fulfill({ headers, json: [PRODUCT] }));
  await page.goto('/en/shop');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /View Cart/ }).click();
  await page.getByRole('button', { name: /Checkout/i }).click();
}

describe('Shop as a visitor', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  /** Fills in the first step of the checkout. */
  async function fillDetails(page: Page) {
    await page.getByLabel('Your name *').fill('Test Person');
    await page.getByLabel('Mobile number *').fill('01712345678');
    await page.getByLabel('Division *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('District *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('Home address *').fill('House 1, Road 2');
  }

  /** Answers for the order route, and keeps what was sent to it. */
  async function takeOrders(page: Page, isPaymentOn: boolean) {
    const orders: Array<Record<string, any>> = [];
    const payments: Array<Record<string, any>> = [];
    await page.route('**/api/shop/guest-order', (route) => {
      orders.push(route.request().postDataJSON());
      const order = { order_id: TRACKED.id, order_code: TRACKED.code, total: 560, payment_method: 'cash' };
      return route.fulfill({ json: { order } });
    });
    await page.route('**/api/payments/session', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { available: isPaymentOn } });
      payments.push(route.request().postDataJSON());
      return route.fulfill({ status: 502, json: { error: 'closed' } });
    });
    return { orders, payments };
  }

  test('a visitor orders without an account and is taken to tracking', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    const { orders, payments } = await takeOrders(page, false);
    await orderOne(page);
    await page.getByRole('heading', { name: 'Your details and address' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/en/shop');
    await fillDetails(page);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('alert').getByText('Enter a valid email address').waitFor();
    await page.getByLabel('Email *').fill('Buyer@Example.test');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-guest.png` });
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('No advance is needed right now.').waitFor();
    await page.getByRole('button', { name: 'Place Order' }).click();
    await page.getByText('Order Successful!').waitFor();

    assert.equal(orders.length, 1);
    assert.equal(orders[0]!.email, 'buyer@example.test');
    assert.equal(orders[0]!.provider_id, SHOP);
    assert.equal(orders[0]!.payment_method, 'cash');
    assert.equal(payments.length, 0);
    await page.getByRole('dialog').getByRole('link', { name: 'Track my orders' }).click();
    await page.waitForURL(`${BASE_URL}/en/shop/track?code=${TRACKED.code}`);
    assert.equal(await page.getByLabel('Order number').inputValue(), TRACKED.code);
  });

  test('the advance of an order without an account is paid with its own reference', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    const { orders, payments } = await takeOrders(page, true);
    await orderOne(page);
    await fillDetails(page);
    await page.getByLabel('Email *').fill('buyer@example.test');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    // Only the advance is paid online without an account
    assert.equal(await page.getByRole('dialog').getByText('Online Payment').count(), 0);
    await page.getByRole('button', { name: /Pay .*60/ }).click();
    await page.getByText('The payment page could not be opened').waitFor();
    assert.equal(payments.length, 1);
    assert.equal(payments[0]!.advance, true);
    assert.equal(payments[0]!.clientRef, orders[0]!.client_ref);
  });

  test('an order is found by its number and mobile number', async () => {
    const page = await openPage(browser, '/en/shop', {}, 360);
    const asked: Array<Record<string, any>> = [];
    await page.route('**/api/shop/track', (route) => {
      asked.push(route.request().postDataJSON());
      return asked.length === 1
        ? route.fulfill({ status: 404, json: { error: 'not_found' } })
        : route.fulfill({ json: { order: TRACKED } });
    });
    assert.equal(await page.getByRole('link', { name: /Sign up to shop/ }).count(), 0);
    await page.getByRole('link', { name: 'Track my orders' }).click();
    await page.getByRole('heading', { name: 'Track your order' }).waitFor();
    await page.getByRole('button', { name: 'Show my order' }).click();
    await page.getByText('Enter the order number and a valid mobile number').waitFor();
    assert.equal(asked.length, 0);

    await page.getByLabel('Order number').fill('pr-ord-261230-ab12cd34');
    await page.getByLabel('Mobile number').fill('01712345678');
    await page.getByRole('button', { name: 'Show my order' }).click();
    await page.getByText('No order matches').waitFor();
    await page.getByRole('button', { name: 'Show my order' }).click();
    const step = page.getByRole('list', { name: 'Order progress' }).locator('[aria-current=step]');
    await step.getByText('On the way').waitFor();
    assert.equal(asked[1]!.code, TRACKED.code);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-track-guest.png`, fullPage: true });
  });

  test('a coloured box shows the products of its category', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    await page.route(`${SUPABASE_URL}/rest/v1/products*`, (route) => route.fulfill({ headers, json: [PRODUCT] }));
    await page.goto('/en/shop');
    await page.getByRole('img', { name: 'Cat food' }).or(page.getByText('Cat food')).first().waitFor();
    const boxes = page.getByRole('group', { name: 'Choose a kind of product' });
    await boxes.getByRole('button', { name: 'Medicine' }).click();
    await page.getByText('No products found').waitFor();
    await boxes.getByRole('button', { name: 'Food' }).click();
    await page.getByText('Cat food').first().waitFor();
  });

  test('the server refuses an incomplete order and an incomplete search', async () => {
    const page = await openPage(browser, '/en/shop');
    const order = await page.request.post(`${BASE_URL}/api/shop/guest-order`, { data: {} });
    assert.equal(order.status(), 400);
    assert.deepEqual(await order.json(), { code: 'invalid' });
    const search = await page.request.post(`${BASE_URL}/api/shop/track`, { data: { code: TRACKED.code } });
    assert.equal(search.status(), 400);
  });

  test('the shop route refuses people who are not signed in', async () => {
    const page = await openPage(browser, '/en/shop');
    const answer = await page.request.post(`${BASE_URL}/api/shop/orders`, { data: { action: 'approve' } });
    assert.equal(answer.status(), 401);
  });

  test('the list of orders still needs an account', async () => {
    const page = await openPage(browser, '/en/shop/orders');
    await page.waitForURL(`${BASE_URL}/en/login**`);
  });
});

describe('Shop orders', () => {
  let browser: Browser;
  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' });
  });
  after(() => browser?.close());

  const ORDER = {
    id: 'dddddddd-0000-4000-8000-000000000001',
    code: 'PR-ORD-WAIT',
    owner_id: session.user.id,
    provider_id: SHOP,
    shipping_address: 'House 1, Road 2',
    phone: '01712345678',
    status: 'placed',
    subtotal: 500,
    delivery_fee: 60,
    total: 560,
    payment_method: 'cash',
    payment_status: 'pending',
    advance_amount: 60,
    advance_paid_at: '2026-12-29T00:00:00Z',
    created_at: '2026-12-29T00:00:00Z',
    items: [],
  };

  async function signIn(page: Page, orders: object[]) {
    await page.route(`${SUPABASE_URL}/rest/v1/orders*`, (route) =>
      route.fulfill({ headers, json: route.request().method() === 'GET' ? orders : undefined })
    );
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
    await page.locator('form button[type=submit]').click();
  }

  test('the owner approves an order, and only a paid one', async () => {
    const page = await openPage(
      browser,
      '/en/login?next=/en/dashboard/vendor/orders',
      { roles: [['provider', 'verified']], businesses: ['pet_shop'] },
      360
    );
    const unpaid = { ...ORDER, id: 'dddddddd-0000-4000-8000-000000000002', code: 'PR-ORD-UNPAID', advance_paid_at: null };
    const asked: Array<Record<string, unknown>> = [];
    await page.route('**/api/shop/orders', (route) => {
      asked.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true, email: 'sent' } });
    });
    await signIn(page, [ORDER, unpaid]);
    await page.getByText('PR-ORD-UNPAID').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Approve', exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Approve', exact: true }).click();
    await page.getByText('Order approved. The buyer has been emailed.').waitFor();
    assert.equal(asked.length, 1);
    assert.equal(asked[0]!.orderId, ORDER.id);
    assert.equal(asked[0]!.action, 'approve');
  });

  test('the buyer sees how far the order is', async () => {
    const page = await openPage(browser, '/en/login?next=/en/shop/orders', {}, 360);
    await signIn(page, [{ ...ORDER, status: 'shipped' }]);
    const step = page.getByRole('list', { name: 'Order progress' }).locator('[aria-current=step]');
    await step.getByText('On the way').waitFor();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-track.png` });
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
    await orderOne(page);
    return { orders, paid: () => payments };
  }

  test('a signed-in buyer orders with cash on delivery and pays no advance', async () => {
    const page = await openPage(browser, '/en/login?next=/en/terms', {}, 360);
    await fillLogin(page, `person-${crypto.randomUUID()}@example.test`);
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
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-cash.png` });

    await page.getByRole('button', { name: 'Place Order' }).click();
    await page.getByText('Order Successful!').waitFor();
    await page.getByText('PR-ORD-CASH').first().waitFor();
    assert.equal(orders.length, 1);
    assert.equal(orders[0]!.p_payment_method, 'cash');
    assert.equal(paid(), 0);
  });
});
