import type { ShopOrder } from '@pranora/validation';

/**
 * What must be paid before an order counts: the delivery fee inside Dhaka, half of the total
 * elsewhere, rounded up to a whole taka. Only for showing it; set_order_advance in the database
 * decides the real amount.
 */
export function orderAdvance(subtotal: number, deliveryFee: number): number {
  return deliveryFee <= 60 ? deliveryFee : Math.ceil((subtotal + deliveryFee) / 2);
}

type AdvanceFields = Pick<
  ShopOrder,
  'status' | 'total' | 'payment_method' | 'payment_status' | 'advance_amount' | 'advance_paid_at'
>;

/** The order waits for its advance. Orders from before the rule have no advance. */
export function needsAdvance(order: AdvanceFields): boolean {
  return (
    order.status === 'placed' &&
    Number(order.advance_amount ?? 0) > 0 &&
    !order.advance_paid_at &&
    order.payment_status !== 'paid'
  );
}

/** The money has arrived, and the shop has not approved the order yet. */
export function awaitsApproval(order: AdvanceFields): boolean {
  return order.status === 'placed' && !needsAdvance(order);
}

/** What the customer hands over on delivery. */
export function cashDue(order: AdvanceFields): number {
  if (order.payment_method !== 'cash') return 0;
  return Number(order.total) - (order.advance_paid_at ? Number(order.advance_amount ?? 0) : 0);
}
