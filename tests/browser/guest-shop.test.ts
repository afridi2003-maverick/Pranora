/** Buying from the shop: signing up for it, ordering, approving and tracking. */

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { BASE_URL, PASSWORD, SUPABASE_URL, fillLogin, openPage, session } from './app.ts';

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

  test('a visitor signs up once, and the cart and address are waiting at the checkout', async () => {
    const page = await openPage(browser, '/en/terms', {}, 360);
    const saved: Array<Record<string, any>> = [];
    const accounts: Array<Record<string, any>> = [];
    await page.route('**/api/auth/signup', (route) => {
      accounts.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { success: true, email: 'new@example.test', phone: '+8801712345678' } });
    });
    await page.route('**/api/auth/verify-otp', (route) => route.fulfill({ json: { success: true, session } }));
    await page.route(`${SUPABASE_URL}/rest/v1/addresses*`, (route) => {
      const method = route.request().method();
      if (method === 'POST') saved.push(route.request().postDataJSON());
      if (method === 'GET') return route.fulfill({ headers, json: saved.filter((row) => row.address_line) });
      return route.fulfill({ headers, status: method === 'POST' ? 201 : 200 });
    });
    await page.route(`${SUPABASE_URL}/rest/v1/profiles*`, (route) => {
      if (route.request().method() !== 'PATCH') {
        const json = { id: session.user.id, full_name: 'Test Person', phone: '+8801712345678', district_id: saved.length ? 18 : null };
        return route.request().method() === 'GET' ? route.fulfill({ headers, json }) : route.fulfill({ headers });
      }
      saved.unshift(route.request().postDataJSON());
      return route.fulfill({ headers, status: 204 });
    });
    await orderOne(page);
    await page.waitForURL('**/en/shop/signup');

    await page.getByLabel('Full Name *').fill('Test Person');
    await page.getByLabel('Phone Number *').fill('01712345678');
    await page.getByLabel('Email Address *').fill('new@example.test');
    await page.locator('#signup-password').fill(PASSWORD);
    await page.locator('#signup-confirm-password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign Up', exact: true }).click();
    await page.getByRole('alert').getByText('Choose your division and district').waitFor();
    assert.equal(accounts.length, 0);

    await page.getByLabel('Division *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('District *').selectOption({ label: 'Dhaka' });
    await page.getByLabel('Home address *').fill('House 1, Road 2');
    assert.equal(await page.getByText('Choose your division and district').count(), 0);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-signup.png`, fullPage: true });
    await page.getByRole('button', { name: 'Sign Up', exact: true }).click();
    await page.locator('#otp-code').fill('123456');
    await page.locator('form button[type=submit]').click();

    await page.waitForURL(`${BASE_URL}/en/shop`);
    await page.getByRole('heading', { name: 'Your details and address' }).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('textarea')].some((box) => box.value === 'House 1, Road 2'));
    assert.equal(accounts.length, 1);
    assert.equal(saved[0]!.district_id, 18);
    assert.equal(saved[1]!.address_line, 'House 1, Road 2');
    assert.equal(saved[1]!.user_id, session.user.id);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('House 1, Road 2, District: Dhaka').waitFor();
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

  test('ordering without an account is closed on the server too', async () => {
    const page = await openPage(browser, '/en/shop');
    const answer = await page.request.post(`${BASE_URL}/api/shop/guest-order`, { data: {} });
    assert.equal(answer.status(), 403);
    assert.deepEqual(await answer.json(), { code: 'unavailable' });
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
