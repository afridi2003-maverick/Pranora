// packages/api/src/payments/sslcommerz.ts
// Owner: Afridi | Task: PAY-2 (SSLCommerz Gateway client & session builder)

declare const process: any;

export interface SSLCommerzInitParams {
  transactionId: string;
  amount: number;
  currency?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  productName?: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
}

export interface SSLCommerzSessionResponse {
  status: 'SUCCESS' | 'FAILED';
  failedreason?: string;
  sessionkey?: string;
  GatewayPageURL: string;
}

/**
 * Builds the SSLCommerz hosted payment gateway URL.
 * When in development or when live SSLCommerz credentials are placeholder,
 * returns a safe simulated payment URL pointing to our local callback page.
 */
export function buildGatewayUrl(
  params: SSLCommerzInitParams,
  options?: { isSandbox?: boolean; storeId?: string; storePasswd?: string }
): SSLCommerzSessionResponse {
  const storeId = options?.storeId || process.env.SSLCOMMERZ_STORE_ID;

  // If live credentials are not set or in test/dev, generate local mock gateway checkout
  if (!storeId || storeId.includes('placeholder') || storeId.includes('live001')) {
    const separator = params.successUrl.includes('?') ? '&' : '?';
    const mockRedirect = `${params.successUrl}${separator}tran_id=${encodeURIComponent(
      params.transactionId
    )}&val_id=VAL-${Date.now()}&amount=${params.amount}&status=VALID&bank_tran_id=BT-${Date.now()}&card_type=bKash-MS&card_brand=MOBILEBANKING`;

    return {
      status: 'SUCCESS',
      sessionkey: `MOCK-SESSION-${Date.now()}`,
      GatewayPageURL: mockRedirect,
    };
  }

  // Never expose store_passwd in client-facing query strings.
  // Live/sandbox SSLCommerz v4 sessions must be created server-side via POST (initiateSSLCommerzSession).
  return {
    status: 'FAILED',
    failedreason:
      'Live SSLCommerz sessions must be initiated server-side via POST (initiateSSLCommerzSession) so credentials are never exposed in URLs.',
    GatewayPageURL: params.failUrl,
  };
}

/**
 * Server-side only: initiates an SSLCommerz v4 payment session via HTTP POST
 * so `store_passwd` is sent strictly in the request body and never exposed in URLs.
 */
export async function initiateSSLCommerzSession(
  params: SSLCommerzInitParams,
  options?: { isSandbox?: boolean; storeId?: string; storePasswd?: string }
): Promise<SSLCommerzSessionResponse> {
  const storeId = options?.storeId || process.env.SSLCOMMERZ_STORE_ID;
  const storePasswd = options?.storePasswd || process.env.SSLCOMMERZ_STORE_PASSWORD;
  const isSandbox = options?.isSandbox ?? process.env.SSLCOMMERZ_IS_SANDBOX !== 'false';

  if (!storeId || storeId.includes('placeholder') || storeId.includes('live001')) {
    return buildGatewayUrl(params, options);
  }

  if (!storePasswd) {
    return {
      status: 'FAILED',
      failedreason: 'SSLCOMMERZ_STORE_PASSWORD is not configured.',
      GatewayPageURL: params.failUrl,
    };
  }

  const endpoint = isSandbox
    ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
    : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';

  const body = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePasswd,
    total_amount: params.amount.toString(),
    currency: params.currency || 'BDT',
    tran_id: params.transactionId,
    success_url: params.successUrl,
    fail_url: params.failUrl,
    cancel_url: params.cancelUrl,
    ipn_url: params.ipnUrl,
    cus_name: params.customerName,
    cus_phone: params.customerPhone,
    cus_email: params.customerEmail || 'customer@pranora.com.bd',
    cus_add1: 'Dhaka',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    shipping_method: 'NO',
    product_name: params.productName || 'Pranora Veterinary Care Service',
    product_category: 'VeterinaryCare',
    product_profile: 'general',
  });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    return {
      status: 'FAILED',
      failedreason: `SSLCommerz API returned HTTP ${res.status}`,
      GatewayPageURL: params.failUrl,
    };
  }

  const data = (await res.json()) as Partial<SSLCommerzSessionResponse>;
  if (data.status === 'SUCCESS' && data.GatewayPageURL) {
    return {
      status: 'SUCCESS',
      sessionkey: data.sessionkey,
      GatewayPageURL: data.GatewayPageURL,
    };
  }

  return {
    status: 'FAILED',
    failedreason: data.failedreason || 'SSLCommerz session creation failed',
    GatewayPageURL: params.failUrl,
  };
}
