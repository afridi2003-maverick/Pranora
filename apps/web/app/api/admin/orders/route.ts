import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  isUuid,
  logAdminAudit,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';
import { sendOrderEmail } from '../../../../lib/orderEmail';

export const runtime = 'nodejs';

/** What the database says when an order cannot be decided any more. */
const CHANGED = /order_not_waiting|order_not_found|advance has not been paid|Cannot cancel order/;

/** Approves or refuses a shop order, or emails the receipt of an approved one again. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');
  const { orderId, action } = body;
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
  if (!isUuid(orderId)) return badRequest('Invalid order ID.');
  if (action !== 'approve' && action !== 'refuse' && action !== 'receipt') {
    return badRequest('Invalid action.');
  }
  if (action === 'refuse' && !reason) return badRequest('reason_required');

  const { data: order, error: readError } = await ctx.supabaseAdmin
    .from('orders')
    .select('status')
    .eq('id', orderId)
    .maybeSingle();
  if (readError) return serverError('read order', readError);
  if (!order) return badRequest('order_changed', 409);
  const waits = order.status === 'placed';
  if (waits === (action === 'receipt') || order.status === 'cancelled') {
    return badRequest('order_changed', 409);
  }

  if (action !== 'receipt') {
    // As the admin, so the database checks their rights itself
    const { error } =
      action === 'approve'
        ? await ctx.asUser.rpc('approve_shop_order', { p_order_id: orderId })
        : await ctx.asUser.rpc('cancel_shop_order', { p_order_id: orderId, p_reason: reason });
    if (error) {
      return CHANGED.test(error.message)
        ? badRequest('order_changed', 409)
        : serverError(`${action} order`, error);
    }
    await logAdminAudit(
      ctx,
      action === 'approve' ? 'ORDER_APPROVE' : 'ORDER_REFUSE',
      'orders',
      orderId,
      { status: order.status },
      action === 'approve' ? { status: 'confirmed' } : { status: 'cancelled', reason }
    );
  }

  const email = await sendOrderEmail(
    ctx.supabaseAdmin,
    orderId,
    action === 'refuse' ? reason : undefined
  );
  return NextResponse.json({ success: true, email });
}
