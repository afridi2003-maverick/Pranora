import type { ShopOrder } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { toPage, type Page } from '../provider/doctorRules.ts';

export const ADMIN_ORDER_VIEWS = ['waiting', 'unpaid', 'approved', 'all'] as const;
export type AdminOrderView = (typeof ADMIN_ORDER_VIEWS)[number];

export interface AdminOrder extends ShopOrder {
  guest_email?: string | null;
  receipt_sent_at?: string | null;
  shop?: { name_bn: string | null; name_en: string | null } | null;
}

/** Shop orders for an admin, newest first. `waiting` holds the ones that awaitsApproval() names. */
export async function listAdminOrders(
  client: TypedSupabaseClient,
  { view, page = 0, pageSize = 20 }: { view: AdminOrderView; page?: number; pageSize?: number }
): Promise<Page<AdminOrder>> {
  let query = (client as any)
    .from('orders')
    .select(
      '*, shop:providers(name_bn, name_en), items:order_items(id, order_id, product_id, quantity, unit_price, product:products(*))'
    );
  if (view === 'waiting') {
    query = query
      .eq('status', 'placed')
      .or('advance_amount.lte.0,advance_paid_at.not.is.null,payment_status.eq.paid');
  }
  if (view === 'unpaid') {
    query = query
      .eq('status', 'placed')
      .gt('advance_amount', 0)
      .is('advance_paid_at', null)
      .neq('payment_status', 'paid');
  }
  if (view === 'approved') query = query.in('status', ['confirmed', 'shipped', 'delivered', 'returned']);

  const start = page * pageSize;
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  return toPage<AdminOrder>(data ?? [], pageSize);
}
