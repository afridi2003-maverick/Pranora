import { NextResponse } from 'next/server';
import { TrackOrderSchema, type TrackedOrder } from '@pranora/validation';
import { getClientIp } from '../../../../lib/adminAuth';
import { corsHeaders, preflight, serviceSupabase } from '../../../../lib/auth-server';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const OPTIONS = preflight;

/**
 * Where an order is, for whoever has its number and the mobile number it was placed with.
 * Never returns the name, address, phone or email address of the buyer.
 */
export async function POST(request: Request) {
  const headers = { ...corsHeaders(request), 'Cache-Control': 'no-store' };
  const refuse = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

  const parsed = TrackOrderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse('invalid', 400);
  const supabase = serviceSupabase();
  if (!supabase) return refuse('unavailable', 503);

  // Counted for the visitor and for the order, so the mobile number of an order cannot be guessed
  const waits = await Promise.all([
    takeRequestSlot('track-ip', getClientIp(request) ?? 'unknown', 30, 600),
    takeRequestSlot('track-order', parsed.data.code, 20, 600),
  ]);
  if (Math.max(...waits) > 0) return refuse('too_many', 429);

  const { data, error } = await supabase
    .from('orders')
    .select(
      'id, code, phone, status, delivery_fee, total, payment_method, payment_status, advance_amount, advance_paid_at, created_at, items:order_items(id, quantity, unit_price, product:products(name_bn, name_en))'
    )
    .eq('code', parsed.data.code)
    .maybeSingle<TrackedOrder & { phone: string }>();
  if (error) {
    console.error('[track]', error.code, error.message);
    return refuse('failed', 500);
  }
  // The same answer for a wrong number, so nobody learns which orders exist
  const digits = (phone: string) => phone.replace(/\D/g, '').slice(-11);
  if (!data || digits(data.phone) !== digits(parsed.data.phone)) return refuse('not_found', 404);

  const { phone: _phone, ...order } = data;
  return NextResponse.json({ order }, { headers });
}
