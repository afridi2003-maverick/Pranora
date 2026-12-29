// packages/api/src/payments/sslcommerz.ts
// Owner: Afridi | Task: PAY-2 (SSLCommerz gateway)
// Server only: these calls carry the store password.

export interface SslCommerzStore {
  storeId: string;
  storePassword: string;
  isSandbox: boolean;
}

export interface SSLCommerzInitParams {
  transactionId: string;
  amount: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  productName: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  /** What the buyer chose. Opens that wallet directly when the store has it. */
  method?: string;
}

export interface ConfirmedPayment {
  transactionId: string;
  amount: number;
  currency: string;
  bankTransactionId?: string;
  cardType?: string;
  cardBrand?: string;
}

const host = (store: SslCommerzStore) =>
  store.isSandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';

interface GatewayChannel {
  name?: string;
  redirectGatewayURL?: string;
}

/** SSLCommerz sells Rocket under the name of its bank. Cards have many channels, so they are chosen there. */
const WALLETS: Record<string, RegExp> = {
  bkash: /bkash/i,
  nagad: /nagad/i,
  rocket: /rocket|dbbl mobile/i,
};

/** Starts a payment and returns the address of the gateway page. */
export async function initiateSSLCommerzSession(
  store: SslCommerzStore,
  params: SSLCommerzInitParams
): Promise<string> {
  const res = await fetch(`${host(store)}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      store_id: store.storeId,
      store_passwd: store.storePassword,
      total_amount: params.amount.toFixed(2),
      currency: 'BDT',
      tran_id: params.transactionId,
      success_url: params.successUrl,
      fail_url: params.failUrl,
      cancel_url: params.cancelUrl,
      ipn_url: params.ipnUrl,
      cus_name: params.customerName,
      cus_phone: params.customerPhone,
      cus_email: params.customerEmail,
      cus_add1: 'Bangladesh',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      shipping_method: 'NO',
      product_name: params.productName,
      product_category: 'PetCare',
      product_profile: 'general',
    }).toString(),
  });
  if (!res.ok) throw new Error(`SSLCommerz answered HTTP ${res.status}`);

  const data = (await res.json()) as {
    status?: string;
    GatewayPageURL?: string;
    failedreason?: string;
    desc?: GatewayChannel[];
  };
  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw new Error(`SSLCommerz refused the payment: ${data.failedreason || 'no reason given'}`);
  }
  const wallet = WALLETS[params.method ?? ''];
  const channel =
    wallet && Array.isArray(data.desc)
      ? data.desc.find((item) => wallet.test(item.name ?? '') && item.redirectGatewayURL)
      : undefined;
  // Without a direct address the buyer picks the wallet on the gateway's own page
  return channel?.redirectGatewayURL ?? data.GatewayPageURL;
}

/**
 * Asks SSLCommerz whether a payment really happened. Everything the browser or a callback
 * says about a payment can be made up; only this answer counts. Null means not confirmed.
 */
export async function validateSSLCommerzPayment(
  store: SslCommerzStore,
  validationId: string
): Promise<ConfirmedPayment | null> {
  const query = new URLSearchParams({
    val_id: validationId,
    store_id: store.storeId,
    store_passwd: store.storePassword,
    format: 'json',
  });
  const res = await fetch(`${host(store)}/validator/api/validationserverAPI.php?${query}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`SSLCommerz validation answered HTTP ${res.status}`);

  const data = (await res.json()) as Record<string, string | undefined>;
  if (data.status !== 'VALID' && data.status !== 'VALIDATED') return null;
  // SSLCommerz asks merchants to hold risky payments and check them by hand
  if (String(data.risk_level) === '1') return null;

  return {
    transactionId: data.tran_id ?? '',
    amount: Number(data.currency_amount ?? data.amount),
    currency: data.currency_type ?? data.currency ?? '',
    bankTransactionId: data.bank_tran_id,
    cardType: data.card_type,
    cardBrand: data.card_brand,
  };
}
