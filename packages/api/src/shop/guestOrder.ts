import type { CreateShopOrderInput } from '@pranora/validation';

export type GuestOrderCode =
  | 'invalid'
  | 'out_of_stock'
  | 'shop_closed'
  | 'too_many_items'
  | 'too_many_orders'
  | 'unavailable'
  | 'failed';

/** What to tell the person, as a translation key. */
export const GUEST_ORDER_MESSAGES: Record<GuestOrderCode, string> = {
  invalid: 'services:shop.guest.invalid',
  out_of_stock: 'services:shop.outOfStockNow',
  shop_closed: 'services:shop.shopClosed',
  too_many_items: 'services:shop.guest.tooManyItems',
  too_many_orders: 'services:shop.guest.tooManyOrders',
  unavailable: 'services:shop.guest.unavailable',
  failed: 'services:shop.guest.failed',
};

export class GuestOrderError extends Error {
  readonly code: GuestOrderCode;
  constructor(code: GuestOrderCode) {
    super(code);
    this.code = code;
  }
}

/** Turns what create_guest_shop_order refused into a code that is safe to show. */
export function guestOrderCode(error: { code?: string; message?: string }): GuestOrderCode {
  // The function is not in the database yet
  if (error.code === 'PGRST202' || error.code === '42883') return 'unavailable';
  const message = error.message ?? '';
  if (/insufficient stock|not available/i.test(message)) return 'out_of_stock';
  if (/not taking orders/i.test(message)) return 'shop_closed';
  if (/at most 10/i.test(message)) return 'too_many_items';
  if (/too many open orders/i.test(message)) return 'too_many_orders';
  return 'failed';
}

export interface PlacedGuestOrder {
  order_id: string;
  order_code: string;
  total: number;
  payment_method: string;
}

/** Places a cash order without an account, through the web server. Throws a GuestOrderError. */
export async function createGuestShopOrder(
  input: CreateShopOrderInput,
  baseUrl = ''
): Promise<PlacedGuestOrder> {
  let body: { order?: PlacedGuestOrder; code?: GuestOrderCode } | null = null;
  try {
    const response = await fetch(`${baseUrl}/api/shop/guest-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    body = await response.json();
  } catch {
    throw new GuestOrderError('failed');
  }
  if (body?.order) return body.order;
  throw new GuestOrderError(body?.code && body.code in GUEST_ORDER_MESSAGES ? body.code : 'failed');
}
