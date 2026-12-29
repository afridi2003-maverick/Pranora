import type { OrderStatus } from '@pranora/validation';

/** The chip colour of each order status. */
export const ORDER_CHIP: Record<OrderStatus, 'pending' | 'confirmed' | 'completed' | 'neutral'> = {
  placed: 'pending',
  confirmed: 'confirmed',
  shipped: 'confirmed',
  delivered: 'completed',
  cancelled: 'neutral',
  returned: 'neutral',
};
