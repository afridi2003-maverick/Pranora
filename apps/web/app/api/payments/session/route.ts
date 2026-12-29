import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { ONLINE_METHODS } from '@pranora/validation';
import { initiateSSLCommerzSession, resolvePublicSupabaseConfig, type SslCommerzStore } from '@pranora/api';
import {
  badRequest,
  getClientIp,
  getSupabaseAdminClient,
  isUuid,
  readJsonObject,
  requireAuth,
} from '../../../../lib/adminAuth';
import { getPaymentStore } from '../../../../lib/onlinePayments';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS: readonly string[] = ONLINE_METHODS;

/** Tells the app whether to offer online payment at all. */
export function GET() {
  return NextResponse.json({ available: getPaymentStore() !== null });
}

interface Buyer {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
}

/**
 * Starts a payment for the caller's own booking, order or online consultation, or for the advance
 * of a shop order (`advance: true`). A guest proves the order is theirs with its `clientRef`.
 * The amount comes from the database.
 */
export async function POST(req: NextRequest) {
  const body = await readJsonObject(req);
  if (body?.advance === true && isUuid(body.clientRef)) return payGuestAdvance(req, body);

  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const store = getPaymentStore();
  if (!store) return badRequest('Online payment is not available.', 503);

  const bookingId = body?.bookingId;
  const orderId = body?.orderId;
  const consultationId = body?.consultationId;
  const method = body?.method;
  if (
    [bookingId, orderId, consultationId].filter(isUuid).length !== 1 ||
    !METHODS.includes(String(method))
  ) {
    return badRequest('Choose one thing to pay for and a payment method.');
  }
  if ((await takeRequestSlot('pay', auth.user.id, 10, 600)) > 0) {
    return badRequest('Too many attempts. Please wait and try again.', 429);
  }

  // Runs as the buyer, so the database checks that what they pay for is theirs
  const { url, key } = resolvePublicSupabaseConfig();
  const asBuyer = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: req.headers.get('authorization') ?? '' } },
  });
  const { data, error } = isUuid(bookingId)
    ? await asBuyer.rpc('init_online_payment', {
        p_booking_id: bookingId,
        p_method: method,
        p_amount: null,
      })
    : isUuid(orderId)
      ? await asBuyer.rpc(
          body?.advance === true ? 'init_order_advance_payment' : 'init_order_online_payment',
          { p_order_id: orderId, p_method: method }
        )
      : await asBuyer.rpc('init_consult_online_payment', {
          p_consultation_id: consultationId,
          p_method: method,
        });
  if (error || !data?.transactionId) {
    console.error('[payments] could not start', error?.message);
    return badRequest('This cannot be paid online.', 409);
  }

  const { data: buyer } = await auth.supabaseAdmin
    .from('profiles')
    .select('full_name, phone, email')
    .eq('id', auth.user.id)
    .maybeSingle();
  // SSLCommerz refuses a payment without a number, and an account may have none
  const { data: order } = isUuid(orderId)
    ? await auth.supabaseAdmin.from('orders').select('phone').eq('id', orderId).maybeSingle()
    : { data: null };

  return openGateway(
    req,
    store,
    data,
    {
      name: buyer?.full_name,
      phone: order?.phone || buyer?.phone || auth.user.phone,
      email: buyer?.email || auth.user.email,
    },
    isUuid(orderId)
      ? 'Pranora shop order'
      : isUuid(bookingId)
        ? 'Pranora booking'
        : 'Pranora online consultation',
    body?.locale,
    method
  );
}

async function payGuestAdvance(req: NextRequest, body: Record<string, unknown>) {
  const store = getPaymentStore();
  if (!store) return badRequest('Online payment is not available.', 503);
  if (!isUuid(body.orderId) || !METHODS.includes(String(body.method))) {
    return badRequest('Choose one thing to pay for and a payment method.');
  }
  if ((await takeRequestSlot('pay-guest', getClientIp(req) ?? 'unknown', 20, 600)) > 0) {
    return badRequest('Too many attempts. Please wait and try again.', 429);
  }

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.rpc('init_guest_order_advance_payment', {
    p_order_id: body.orderId,
    p_client_ref: body.clientRef,
    p_method: body.method,
  });
  if (error || !data?.transactionId) {
    console.error('[payments] could not start', error?.message);
    return badRequest('This cannot be paid online.', 409);
  }
  const { data: order } = await admin
    .from('orders')
    .select('phone, guest_email')
    .eq('id', body.orderId)
    .maybeSingle();
  return openGateway(
    req,
    store,
    data,
    { phone: order?.phone, email: order?.guest_email },
    'Pranora shop order',
    body.locale,
    body.method
  );
}

async function openGateway(
  req: NextRequest,
  store: SslCommerzStore,
  payment: { transactionId: string; amount: number | string },
  buyer: Buyer,
  productName: string,
  lang: unknown,
  method: unknown
) {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(req.url).origin;
  const locale = lang === 'en' ? 'en' : 'bn';
  const back = (result: string) =>
    `${baseUrl}/api/payments/return?locale=${locale}&result=${result}&ref=${payment.transactionId}`;

  try {
    const gatewayUrl = await initiateSSLCommerzSession(store, {
      transactionId: payment.transactionId,
      amount: Number(payment.amount),
      customerName: buyer.name || 'Pranora customer',
      customerPhone: buyer.phone || '',
      customerEmail: buyer.email || 'no-reply@pranora.com.bd',
      productName,
      successUrl: back('success'),
      failUrl: back('failed'),
      cancelUrl: back('cancelled'),
      ipnUrl: `${baseUrl}/api/payments/ipn`,
      method: String(method),
    });
    return NextResponse.json({ gatewayUrl });
  } catch (err) {
    console.error('[payments] gateway', err instanceof Error ? err.message : err);
    return badRequest('The payment page could not be opened. Please try again.', 502);
  }
}
