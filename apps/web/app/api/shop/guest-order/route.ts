import { NextResponse } from 'next/server';
import { guestOrderCode, type GuestOrderCode } from '@pranora/api';
import { CreateShopOrderSchema, GuestOrderProofSchema } from '@pranora/validation';
import { getClientIp } from '../../../../lib/adminAuth';
import { corsHeaders, preflight, serviceSupabase } from '../../../../lib/auth-server';
import { checkGuestCode } from '../../../../lib/guestOrderCode';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUS: Record<GuestOrderCode, number> = {
  invalid: 400,
  out_of_stock: 409,
  shop_closed: 409,
  too_many_items: 400,
  too_many_orders: 429,
  bad_code: 403,
  code_too_soon: 429,
  unavailable: 503,
  failed: 500,
};

export const OPTIONS = preflight;

/**
 * A shop order without an account. The emailed code comes first; the advance is paid afterwards
 * through /api/payments/session. The database works out the price and the advance.
 */
export async function POST(request: Request) {
  const headers = corsHeaders(request);
  const refuse = (code: GuestOrderCode) =>
    NextResponse.json({ code }, { status: STATUS[code], headers });

  const body = await request.json().catch(() => null);
  const parsed = CreateShopOrderSchema.safeParse(body);
  const proof = GuestOrderProofSchema.safeParse(body?.proof);
  if (!proof.success) return refuse('bad_code');
  if (!parsed.success || !parsed.data.client_ref || parsed.data.payment_method !== 'cash') {
    return refuse('invalid');
  }
  const order = parsed.data;

  const supabase = serviceSupabase();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabase || !secret) return refuse('unavailable');

  // Many phones share one address, so this only stops a flood; the database limits each number
  if ((await takeRequestSlot('guest-order', getClientIp(request) ?? 'unknown', 20, 3600)) > 0) {
    return refuse('too_many_orders');
  }

  // Ten tries for an address, so the code cannot be guessed
  if (
    (await takeRequestSlot('guest-code-try', proof.data.email, 10, 600)) > 0 ||
    !checkGuestCode(secret, proof.data)
  ) {
    return refuse('bad_code');
  }

  const { data, error } = await supabase.rpc('create_verified_guest_order', {
    p_email: proof.data.email,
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
  const { order_id, order_code, total, payment_method } = data;
  return NextResponse.json({ order: { order_id, order_code, total, payment_method } }, { headers });
}
