import type { OrderStatus, ShopOrder } from '@pranora/validation';

interface Name {
  name_bn: string | null;
  name_en: string | null;
}

/** A shop order as an admin sees it: without the customer's phone, address, email and notes. */
export interface AdminOrder
  extends Pick<
    ShopOrder,
    'id' | 'code' | 'total' | 'payment_method' | 'payment_status' | 'created_at'
  > {
  status: OrderStatus;
  advance_amount: number;
  advance_paid_at: string | null;
  shop: Name | null;
  items: Array<{ quantity: number; product: Name | null }>;
}

/** A row of the orders table with its shop and products. Only the fields read here. */
export type AdminOrderRow = Omit<
  AdminOrder,
  'total' | 'advance_amount' | 'advance_paid_at' | 'items'
> & {
  total: number | string;
  advance_amount?: number | string | null;
  advance_paid_at?: string | null;
  items: AdminOrder['items'] | null;
};

/** Copies only the named fields, so a column added to the table later is not sent by accident. */
export function toAdminOrder(row: AdminOrderRow): AdminOrder {
  const name = (value: Name | null): Name | null =>
    value ? { name_bn: value.name_bn ?? null, name_en: value.name_en ?? null } : null;
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    total: Number(row.total),
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    created_at: row.created_at,
    // Missing until 20261228130000_shop_order_advance.sql has run
    advance_amount: Number(row.advance_amount ?? 0),
    advance_paid_at: row.advance_paid_at ?? null,
    shop: name(row.shop),
    items: (row.items ?? []).map((item) => ({
      quantity: item.quantity,
      product: name(item.product),
    })),
  };
}
