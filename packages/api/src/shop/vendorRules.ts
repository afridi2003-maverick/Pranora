import type { OrderStatus, ShopOrder } from '@pranora/validation';

/** A product with this many left, or fewer, is running low. The database counts it the same way. */
export const LOW_STOCK_AT = 5;

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  confirmed: 'shipped',
  shipped: 'delivered',
  delivered: 'returned',
};

/** The one step a shop may take next, as guard_order_customer_update allows. The first step is the approval, which has its own request. */
export function nextOrderStatus(status: OrderStatus): OrderStatus | null {
  return NEXT_STATUS[status] ?? null;
}

/** Orders that have not left the shop can be cancelled. */
export function canCancelOrder(status: OrderStatus): boolean {
  return status === 'placed' || status === 'confirmed';
}

/** Only cash is confirmed by the shop; online payments are confirmed by the gateway. */
export function canMarkCashReceived(
  order: Pick<ShopOrder, 'status' | 'payment_method' | 'payment_status'>
): boolean {
  return (
    order.payment_method === 'cash' &&
    order.payment_status === 'pending' &&
    (order.status === 'shipped' || order.status === 'delivered')
  );
}

/** A search in either name, with the characters that mean something to the filter made plain. */
export function productSearchFilter(text: string): string | null {
  const plain = text.trim();
  if (!plain) return null;
  const pattern = plain.replace(/[\\%_]/g, '\\$&');
  const quoted = `"%${pattern.replace(/[\\"]/g, '\\$&')}%"`;
  return `name_bn.ilike.${quoted},name_en.ilike.${quoted}`;
}
