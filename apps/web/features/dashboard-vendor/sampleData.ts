import { MOCK_SHOP_PRODUCTS, type MyShop, type ShopOverview } from '@pranora/api';
import type { Product, ShopOrder } from '@pranora/validation';

// Shown only in demo mode; signed-in people always see their own data.

export const SAMPLE_SHOP: MyShop = {
  id: MOCK_SHOP_PRODUCTS[0]!.provider_id,
  nameEn: 'Demo Pet Shop',
  nameBn: 'ডেমো পেট শপ',
  isVerified: true,
};

export const SAMPLE_OVERVIEW: ShopOverview = { newOrders: 1, lowStock: 1, monthEarnings: 8280 };

export const sampleProducts = (): Product[] =>
  MOCK_SHOP_PRODUCTS.slice(0, 4).map((product, index) => ({
    ...product,
    stock: index === 1 ? 3 : product.stock,
    is_active: index !== 3,
  }));

function order(id: string, productIndex: number, hoursAgo: number, rest: Partial<ShopOrder>): ShopOrder {
  const product = MOCK_SHOP_PRODUCTS[productIndex]!;
  const unitPrice = product.sale_price ?? product.price;
  return {
    id,
    code: id.toUpperCase(),
    owner_id: 'demo-customer',
    provider_id: SAMPLE_SHOP.id,
    shipping_address: 'House 0, Road 0, Dhaka',
    phone: '01700000000',
    status: 'placed',
    subtotal: unitPrice,
    delivery_fee: 60,
    total: unitPrice + 60,
    payment_method: 'cash',
    payment_status: 'pending',
    created_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
    items: [
      { id: `${id}-item`, order_id: id, product_id: product.id, quantity: 1, unit_price: unitPrice, product },
    ],
    ...rest,
  };
}

export const sampleOrders = (): ShopOrder[] => [
  order('demo-order-1', 1, 1, {}),
  order('demo-order-2', 4, 20, { status: 'confirmed', payment_method: 'bkash' }),
  order('demo-order-3', 6, 50, { status: 'delivered' }),
];
