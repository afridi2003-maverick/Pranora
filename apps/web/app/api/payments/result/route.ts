import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, getSupabaseAdminClient } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * How a shop order payment went, for a buyer who is not signed in on this browser: a guest, or
 * someone who came from the app. The transaction id is long and random, and the answer names nobody.
 */
export async function GET(req: NextRequest) {
  const tranId = req.nextUrl.searchParams.get('tran_id') ?? '';
  if (!/^PRN-(ADV|ORD)-[0-9A-Z-]{10,40}$/.test(tranId)) return NextResponse.json({ payment: null });
  if ((await takeRequestSlot('pay-result', getClientIp(req) ?? 'unknown', 60, 600)) > 0) {
    return NextResponse.json({ error: 'Too many attempts' }, { status: 429 });
  }

  const { data, error } = await getSupabaseAdminClient()
    .from('payments')
    .select('status, amount, method, purpose, order_id, orders:order_id ( code )')
    .eq('gateway_tran_id', tranId)
    .maybeSingle();
  if (error) {
    console.error('[payments] result', error.message);
    return NextResponse.json({ error: 'Could not read the payment' }, { status: 500 });
  }
  return NextResponse.json({ payment: data });
}
