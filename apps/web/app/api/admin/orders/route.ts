import { NextRequest, NextResponse } from 'next/server';
import { OrderStatusSchema } from '@pranora/validation';
import { badRequest, readPaging, requireAdmin, serverError } from '../../../../lib/adminAuth';
import { toAdminOrder, type AdminOrderRow } from '../../../../lib/adminOrders';

/** Shop orders of every shop, newest first. Read only: a shop handles its own orders. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { searchParams } = new URL(req.url);
  const status = OrderStatusSchema.nullable().safeParse(searchParams.get('status'));
  if (!status.success) return badRequest('Invalid order status.');

  const { page, pageSize, from, to } = readPaging(searchParams, 15, 50);
  let query = ctx.supabaseAdmin
    .from('orders')
    .select(
      '*, shop:providers(name_bn, name_en), items:order_items(quantity, product:products(name_bn, name_en))',
      { count: 'exact' }
    );
  if (status.data) query = query.eq('status', status.data);
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, to);

  // Asking for a page past the end is not an error; it is just empty.
  if (error && error.code !== 'PGRST103') return serverError('list orders', error);

  return NextResponse.json({
    items: ((data ?? []) as unknown as AdminOrderRow[]).map(toAdminOrder),
    total: count ?? 0,
    page,
    pageSize,
  });
}
