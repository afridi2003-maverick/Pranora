import { NextResponse } from 'next/server';
import { guestOrderCode, type GuestOrderCode } from '@pranora/api';
import { CreateShopOrderSchema, GuestEmailSchema } from '@pranora/validation';
import { getClientIp } from '../../../../lib/adminAuth';
import { corsHeaders, preflight, serviceSupabase } from '../../../../lib/auth-server';
import { getPaymentStore } from '../../../../lib/onlinePayments';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUS: Record<GuestOrderCode, number> = {
  invalid: 400,
  out_of_stock: 409,
  shop_closed: 409,
  too_many_items: 400,
  too_many_orders: 429,
  unavailable: 503,
  failed: 500,
};

export const OPTIONS = preflight;

/**
 * A shop order without an account. The advance is paid afterwards through
 * /api/payments/session. The database works out the price and the advance.
 * The order goes to the owner of the shop once the advance is paid, or at once when this server
 * takes no online payment.
 */
export async function POST(request: Request) {
  const headers = corsHeaders(request);
  const refuse = (code: GuestOrderCode) =>
    NextResponse.json({ code }, { status: STATUS[code], headers });

  const body = await request.json().catch(() => null);
  const parsed = CreateShopOrderSchema.safeParse(body);
  const email = GuestEmailSchema.safeParse(body?.email);
  if (!email.success || !parsed.success || !parsed.data.client_ref || parsed.data.payment_method !== 'cash') {
    return refuse('invalid');
  }
  const order = parsed.data;

  const supabase = serviceSupabase();
  if (!supabase) return refuse('unavailable');

  // Many phones share one address, so this only stops a flood; the database limits each number
  if ((await takeRequestSlot('guest-order', getClientIp(request) ?? 'unknown', 20, 3600)) > 0) {
    return refuse('too_many_orders');
  }

  const { data, error } = await supabase.rpc('create_guest_order_with_email', {
    p_email: email.data,
    p_provider_id: order.provider_id,
    p_shipping_address: order.shipping_address,
    p_phone: order.phone,
    p_items: order.items,
    p_delivery_fee: order.delivery_fee,
    p_client_ref: order.client_ref,
    p_notes: order.notes ?? null,
  });
  if (error || !data) {
    const code = guestOrderCode(error ?? {});
    if (code === 'failed' || code === 'unavailable') console.error('[guest-order]', error?.code, error?.message);
    return refuse(code);
  }
  if (!getPaymentStore()) {
    // Nobody can pay the advance, so it is dropped: everything is paid on delivery. This also tells
    // the shop. Safe to repeat, and the buyer's retry returns the same order.
    const { error: releaseError } = await supabase
      .from('orders')
      .update({ advance_amount: 0 })
      .eq('id', data.order_id)
      .is('owner_id', null)
      .eq('status', 'placed')
      .is('advance_paid_at', null)
      .gt('advance_amount', 0);
    if (releaseError) {
      console.error('[guest-order] advance', releaseError.code, releaseError.message);
      return refuse('failed');
    }
  }
  const { order_id, order_code, total, payment_method } = data;
  return NextResponse.json({ order: { order_id, order_code, total, payment_method } }, { headers });
}
