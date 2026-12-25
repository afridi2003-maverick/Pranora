import type { OrderStatus, Product, ProductInput, ShopOrder } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';
import { storePhotos } from '../photos.ts';
import { pickBusiness, toPage, type Page } from '../provider/doctorRules.ts';
import { LOW_STOCK_AT, productSearchFilter } from './vendorRules.ts';

// What a shop owner does on the vendor dashboard. Row security and the guards in the
// database decide what is allowed; the filters here only narrow it further.

export interface MyShop {
  id: string;
  nameEn: string;
  nameBn: string;
  /** Only a verified shop can put products on sale. */
  isVerified: boolean;
}

/** The pet shop the person chose (or their first), or null when they have none. */
export async function getMyShop(
  client: TypedSupabaseClient,
  userId: string,
  chosenId?: string | null
): Promise<MyShop | null> {
  const { data: shops, error } = await (client as any)
    .from('providers')
    .select('id, type, name_en, name_bn, verification')
    .eq('owner_user_id', userId)
    .eq('type', 'pet_shop')
    .order('created_at', { ascending: true });
  if (error) throw error;
  const data = pickBusiness<any>(shops ?? [], 'shop', chosenId);
  return (
    data && {
      id: data.id,
      nameEn: data.name_en,
      nameBn: data.name_bn ?? data.name_en,
      isVerified: data.verification === 'verified',
    }
  );
}

export interface ShopOverview {
  newOrders: number;
  lowStock: number;
  monthEarnings: number;
}

export async function getShopOverview(client: TypedSupabaseClient, shopId: string): Promise<ShopOverview> {
  const { data, error } = await (client as any).rpc('get_shop_overview', { p_provider_id: shopId });
  if (error) throw error;
  return data;
}

export interface ShopProductQuery {
  search?: string;
  show?: 'all' | 'onSale' | 'hidden' | 'lowStock';
  page?: number;
  pageSize?: number;
}

/** The shop's own products, hidden ones included, newest first. */
export async function listShopProducts(
  client: TypedSupabaseClient,
  shopId: string,
  { search = '', show = 'all', page = 0, pageSize = 20 }: ShopProductQuery = {}
): Promise<Page<Product>> {
  let query = (client as any).from('products').select('*').eq('provider_id', shopId);
  const filter = productSearchFilter(search);
  if (filter) query = query.or(filter);
  if (show === 'hidden') query = query.eq('is_active', false);
  if (show === 'onSale' || show === 'lowStock') query = query.eq('is_active', true);
  if (show === 'lowStock') query = query.lte('stock', LOW_STOCK_AT);

  const start = page * pageSize;
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  return toPage<Product>(data ?? [], pageSize);
}

/** Adds a product, or changes one when `productId` is given. */
export async function saveShopProduct(
  client: TypedSupabaseClient,
  shopId: string,
  input: ProductInput,
  productId?: string
): Promise<void> {
  const values = { ...input, images: await storePhotos(client, input.images) };
  const products = (client as any).from('products');
  const { data, error } = await (productId
    ? products.update(values).eq('id', productId).eq('provider_id', shopId)
    : products.insert({ ...values, provider_id: shopId })
  ).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Product not found');
}

/** Products are hidden, never deleted, because past orders still point to them. */
export async function setProductOnSale(
  client: TypedSupabaseClient,
  productId: string,
  onSale: boolean
): Promise<void> {
  const { data, error } = await (client as any)
    .from('products')
    .update({ is_active: onSale })
    .eq('id', productId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Product not found');
}

/** Orders placed with this shop, newest first. */
export async function listShopOrders(
  client: TypedSupabaseClient,
  shopId: string,
  { status, page = 0, pageSize = 20 }: { status?: OrderStatus; page?: number; pageSize?: number } = {}
): Promise<Page<ShopOrder>> {
  let query = (client as any)
    .from('orders')
    .select('*, items:order_items(id, order_id, product_id, quantity, unit_price, product:products(*))')
    .eq('provider_id', shopId);
  if (status) query = query.eq('status', status);

  const start = page * pageSize;
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  return toPage<ShopOrder>(data ?? [], pageSize);
}

/** Moves an order one step on, unless it has changed since it was shown. */
export async function moveShopOrder(
  client: TypedSupabaseClient,
  order: Pick<ShopOrder, 'id' | 'status'>,
  next: OrderStatus
): Promise<void> {
  const { data, error } = await (client as any)
    .from('orders')
    .update({ status: next })
    .eq('id', order.id)
    .eq('status', order.status)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Order has changed');
}

export async function markCashReceived(client: TypedSupabaseClient, orderId: string): Promise<void> {
  const { data, error } = await (client as any)
    .from('orders')
    .update({ payment_status: 'paid' })
    .eq('id', orderId)
    .eq('payment_method', 'cash')
    .eq('payment_status', 'pending')
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Order has changed');
}
