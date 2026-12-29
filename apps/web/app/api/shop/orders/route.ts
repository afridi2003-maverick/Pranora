import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  extractBearerToken,
  getSupabaseUserClient,
  isUuid,
  readJsonObject,
  requireAuth,
  serverError,
} from '../../../../lib/adminAuth';
import { sendOrderEmail } from '../../../../lib/orderEmail';
import { takeRequestSlot } from '../../../../lib/rateLimit';

export const runtime = 'nodejs';

/** What the database says when an order cannot be decided any more. */
const CHANGED = /order_not_waiting|order_not_found|advance has not been paid|Cannot cancel order/;

/** The owner of the shop approves or refuses an order, or emails the receipt of an approved one again. */
export async function POST(req: NextRequest) {
  const ctx = await requireAuth(req);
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
    .select('status, shop:providers!inner(owner_user_id)')
    .eq('id', orderId)
    .eq('shop.owner_user_id', ctx.user.id)
    .maybeSingle();
  if (readError) return serverError('read order', readError);
  // Also the answer for an order of another shop, so nobody can find out which orders exist
  if (!order) return NextResponse.json({ error: 'order_not_found' }, { status: 404 });
  const waits = order.status === 'placed';
  if (waits === (action === 'receipt') || order.status === 'cancelled') {
    return badRequest('order_changed', 409);
  }

  if (action === 'receipt') {
    const wait = await takeRequestSlot('order-receipt', ctx.user.id, 20, 3600);
    if (wait > 0) return badRequest('Too many attempts. Please wait and try again.', 429);
  } else {
    // As the shop owner, so the database checks their rights itself
    const asUser = getSupabaseUserClient(extractBearerToken(req) ?? '');
    const { error } =
      action === 'approve'
        ? await asUser.rpc('approve_shop_order', { p_order_id: orderId })
        : await asUser.rpc('cancel_shop_order', { p_order_id: orderId, p_reason: reason });
    if (error) {
      return CHANGED.test(error.message)
        ? badRequest('order_changed', 409)
        : serverError(`${action} order`, error);
    }
  }

  const email = await sendOrderEmail(
    ctx.supabaseAdmin,
    orderId,
    action === 'refuse' ? reason : undefined
  );
  return NextResponse.json({ success: true, email });
}
