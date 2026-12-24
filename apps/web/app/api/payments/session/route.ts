import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { initiateSSLCommerzSession, resolvePublicSupabaseConfig } from '@pranora/api';
import { badRequest, isUuid, readJsonObject, requireAuth } from '../../../../lib/adminAuth';
import { getPaymentStore } from '../../../../lib/onlinePayments';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS = ['bkash', 'nagad', 'rocket', 'card'];

/** Tells the app whether to offer online payment at all. */
export function GET() {
  return NextResponse.json({ available: getPaymentStore() !== null });
}

/** Starts a payment for the caller's own booking, order or online consultation. The amount comes from the database. */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const store = getPaymentStore();
  if (!store) return badRequest('Online payment is not available.', 503);

  const body = await readJsonObject(req);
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
      ? await asBuyer.rpc('init_order_online_payment', { p_order_id: orderId, p_method: method })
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

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(req.url).origin;
  const locale = body?.locale === 'en' ? 'en' : 'bn';
  const back = (result: string) =>
    `${baseUrl}/api/payments/return?locale=${locale}&result=${result}&ref=${data.transactionId}`;

  try {
    const gatewayUrl = await initiateSSLCommerzSession(store, {
      transactionId: data.transactionId,
      amount: Number(data.amount),
      customerName: buyer?.full_name || 'Pranora customer',
      customerPhone: buyer?.phone || auth.user.phone || '',
      customerEmail: buyer?.email || auth.user.email || 'no-reply@pranora.com.bd',
      productName: isUuid(orderId)
        ? 'Pranora shop order'
        : isUuid(bookingId)
          ? 'Pranora booking'
          : 'Pranora online consultation',
      successUrl: back('success'),
      failUrl: back('failed'),
      cancelUrl: back('cancelled'),
      ipnUrl: `${baseUrl}/api/payments/ipn`,
    });
    return NextResponse.json({ gatewayUrl });
  } catch (err) {
    console.error('[payments] gateway', err instanceof Error ? err.message : err);
    return badRequest('The payment page could not be opened. Please try again.', 502);
  }
}
