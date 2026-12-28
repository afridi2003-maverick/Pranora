/** No payment is made here: every request to the gateway is answered by the test. */

import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import { initiateSSLCommerzSession, validateSSLCommerzPayment } from '../sslcommerz.ts';

const store = { storeId: 'test-store', storePassword: 'test-only', isSandbox: true };
const params = {
  transactionId: 'T1',
  amount: 1250.5,
  customerName: 'Test Person',
  customerPhone: '+8801700000000',
  customerEmail: 'person@example.test',
  productName: 'Vet visit',
  successUrl: 'https://example.test/success',
  failUrl: 'https://example.test/fail',
  cancelUrl: 'https://example.test/cancel',
  ipnUrl: 'https://example.test/ipn',
};

function gateway(body: object, status = 200) {
  const calls: Array<{ url: string; body: string }> = [];
  mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? '') });
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}

const paid = {
  status: 'VALID',
  tran_id: 'T1',
  amount: '1250.50',
  currency: 'BDT',
  risk_level: '0',
  bank_tran_id: 'B1',
};

describe('SSLCommerz', () => {
  afterEach(() => mock.restoreAll());

  test('starting a payment keeps the store password out of the address', async () => {
    const calls = gateway({ status: 'SUCCESS', GatewayPageURL: 'https://sandbox.sslcommerz.com/pay/1' });
    assert.equal(await initiateSSLCommerzSession(store, params), 'https://sandbox.sslcommerz.com/pay/1');
    assert.equal(calls[0]!.url, 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php');
    const sent = new URLSearchParams(calls[0]!.body);
    assert.equal(sent.get('total_amount'), '1250.50');
    assert.equal(sent.get('currency'), 'BDT');
    assert.equal(sent.get('tran_id'), 'T1');
  });

  test('a chosen wallet opens directly, and the full page is the fallback', async () => {
    const page = 'https://sandbox.sslcommerz.com/pay/1';
    const channel = (name: string) => ({ name, redirectGatewayURL: `${page}?channel=${name}` });
    gateway({ status: 'SUCCESS', GatewayPageURL: page, desc: [channel('VISA'), channel('DBBL Mobile Banking'), channel('bKash')] });
    const open = (method?: string) => initiateSSLCommerzSession(store, { ...params, method });
    assert.equal(await open('bkash'), `${page}?channel=bKash`);
    assert.equal(await open('rocket'), `${page}?channel=DBBL Mobile Banking`);
    assert.equal(await open('nagad'), page);
    assert.equal(await open('card'), page);
    assert.equal(await open(), page);
  });

  test('the real gateway is used only outside the sandbox', async () => {
    const calls = gateway(paid);
    await validateSSLCommerzPayment({ ...store, isSandbox: false }, 'V1');
    await validateSSLCommerzPayment(store, 'V1');
    assert.deepEqual(calls.map((call) => new URL(call.url).host), ['securepay.sslcommerz.com', 'sandbox.sslcommerz.com']);
  });

  test('a refused start is an error, not an empty page', async () => {
    gateway({ status: 'FAILED', failedreason: 'Store is closed' });
    await assert.rejects(initiateSSLCommerzSession(store, params), /Store is closed/);
    mock.restoreAll();
    gateway({ status: 'SUCCESS' });
    await assert.rejects(initiateSSLCommerzSession(store, params), /refused/);
  });

  test('a confirmed payment reports the amount in the currency of the order', async () => {
    gateway({ ...paid, amount: '1250.50', currency_amount: '10.00', currency_type: 'USD' });
    const payment = await validateSSLCommerzPayment(store, 'V1');
    assert.equal(payment?.amount, 10);
    assert.equal(payment?.currency, 'USD');
    assert.equal(payment?.transactionId, 'T1');
  });

  test('anything but a clear yes is not a payment', async () => {
    for (const answer of [
      { ...paid, status: 'INVALID_TRANSACTION' },
      { ...paid, status: 'PENDING' },
      { ...paid, risk_level: '1' },
      {},
    ]) {
      gateway(answer);
      assert.equal(await validateSSLCommerzPayment(store, 'V1'), null);
      mock.restoreAll();
    }
  });

  test('a gateway that does not answer is an error, so nobody is told that they did not pay', async () => {
    gateway({}, 503);
    await assert.rejects(validateSSLCommerzPayment(store, 'V1'), /503/);
  });
});
