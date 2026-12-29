import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  isUuid,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import { sendOrderEmail } from '../../../../lib/orderEmail';

export const runtime = 'nodejs';

/** Emails the receipt of an approved shop order again. The shop itself approves its orders. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { orderId } = body;
  if (!isUuid(orderId)) return badRequest('Invalid order ID.');

  const { data: order, error } = await ctx.supabaseAdmin
    .from('orders')
    .select('status')
    .eq('id', orderId)
    .maybeSingle();
  if (error) return serverError('read order', error);
  if (!order || order.status === 'placed' || order.status === 'cancelled') {
    return badRequest('order_changed', 409);
  }

  const email = await sendOrderEmail(ctx.supabaseAdmin, orderId);
  return NextResponse.json({ success: true, email });
}
