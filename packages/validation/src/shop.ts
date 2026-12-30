import { z } from 'zod';
import { SpeciesSchema, type Species } from './pets.ts';
import { paymentMethodSchema } from './booking.ts';

// ── Product Categories ────────────────────────────────────────────────────────

export const ProductCategorySchema = z.enum([
  'food',
  'medicine',
  'accessories',
  'toys',
  'hygiene',
]);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

/** The animals people can choose between in the shop. Poultry is both chickens and ducks. */
export const SHOP_ANIMALS = ['dog', 'cat', 'cow', 'goat', 'poultry'] as const satisfies readonly Species[];
export type ShopAnimal = (typeof SHOP_ANIMALS)[number];

export const OrderStatusSchema = z.enum([
  'placed',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

// ── Product Schemas ──────────────────────────────────────────────────────────

export const ProductSchema = z.object({
  id: z.string().uuid(),
  provider_id: z.string().uuid(),
  name_bn: z.string().min(1, 'Product name in Bangla is required'),
  name_en: z.string().min(1, 'Product name in English is required'),
  description_bn: z.string().nullable().optional(),
  description_en: z.string().nullable().optional(),
  category: ProductCategorySchema,
  species: z.array(SpeciesSchema).default(['dog', 'cat']),
  price: z.number().min(0, 'Price must be positive'),
  sale_price: z.number().min(0).nullable().optional(),
  stock: z.number().int().min(0).default(0),
  images: z.array(z.string().url()).default([]),
  requires_prescription: z.boolean().default(false),
  is_active: z.boolean().default(true),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
}).refine((p) => p.sale_price == null || p.sale_price < p.price, {
  message: 'Sale price must be below the regular price',
  path: ['sale_price'],
});
export type Product = z.infer<typeof ProductSchema>;

/** The most photos a product can have. */
export const MAX_PRODUCT_PHOTOS = 5;

/** What a shop fills in for a product. The limits match numeric(10,2) and integer columns. */
export const ProductInputSchema = z.object({
  name_bn: z.string().trim().min(1).max(150),
  name_en: z.string().trim().min(1).max(150),
  description_bn: z.string().trim().max(2000).nullable(),
  description_en: z.string().trim().max(2000).nullable(),
  category: ProductCategorySchema,
  species: z.array(SpeciesSchema).min(1),
  price: z.number().positive().max(9_999_999).multipleOf(0.01),
  sale_price: z.number().positive().multipleOf(0.01).nullable(),
  stock: z.number().int().min(0).max(1_000_000),
  /** Addresses of stored photos, or new photos as data URLs. */
  images: z.array(z.string().regex(/^(https?:\/\/|data:image\/(jpeg|png|webp);)/)).max(MAX_PRODUCT_PHOTOS),
  requires_prescription: z.boolean(),
  is_active: z.boolean(),
}).refine((p) => p.sale_price == null || p.sale_price < p.price, {
  message: 'Sale price must be below the regular price',
  path: ['sale_price'],
});
export type ProductInput = z.infer<typeof ProductInputSchema>;

export const ProductFilterSchema = z.object({
  category: ProductCategorySchema.optional(),
  species: SpeciesSchema.optional(),
  query: z.string().optional(),
  inStockOnly: z.boolean().optional(),
  minPrice: z.number().min(0).optional(),
  maxPrice: z.number().min(0).optional(),
});
export type ProductFilter = z.infer<typeof ProductFilterSchema>;

// ── Cart & Order Item Schemas ────────────────────────────────────────────────

export const OrderItemInputSchema = z.object({
  product_id: z.string().uuid('Invalid product ID'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
});
export type OrderItemInput = z.infer<typeof OrderItemInputSchema>;

export const CartItemSchema = z.object({
  product: ProductSchema,
  quantity: z.number().int().min(1),
});
export type CartItem = z.infer<typeof CartItemSchema>;

export const CreateShopOrderSchema = z.object({
  provider_id: z.string().uuid('Valid shop provider ID required'),
  address_id: z.string().uuid().optional(),
  shipping_address: z.string().min(5, 'Shipping address is required'),
  phone: z.string().regex(/^(\+?88)?01[3-9]\d{8}$/, 'Valid Bangladeshi phone number required'),
  items: z.array(OrderItemInputSchema).min(1, 'Cart must have at least one product'),
  payment_method: paymentMethodSchema.default('cash'),
  delivery_fee: z.number().min(0).default(60),
  /** Sent again unchanged on a retry, so the same order is never placed twice */
  client_ref: z.string().uuid().optional(),
  notes: z.string().max(500).optional(),
});
export type CreateShopOrderInput = z.infer<typeof CreateShopOrderSchema>;

/** Where an order without an account gets its receipt. Not verified. */
export const GuestEmailSchema = z.string().trim().toLowerCase().email().max(254);

/** What finds an order without signing in: its number and the mobile number it was placed with. */
export const TrackOrderSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^PR-ORD-[A-Z0-9-]{4,30}$/),
  phone: z.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/),
});
export type TrackOrderInput = z.infer<typeof TrackOrderSchema>;

export const CancelShopOrderSchema = z.object({
  order_id: z.string().uuid('Valid order ID required'),
  reason: z.string().min(3, 'Cancellation reason is required').max(300),
});
export type CancelShopOrderInput = z.infer<typeof CancelShopOrderSchema>;

export const OrderItemSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  product_id: z.string().uuid(),
  quantity: z.number().int().min(1),
  unit_price: z.number().min(0),
  product: ProductSchema.optional(),
});
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const ShopOrderSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  /** Null for an order placed without an account. */
  owner_id: z.string().uuid().nullable(),
  provider_id: z.string().uuid(),
  address_id: z.string().uuid().nullable().optional(),
  shipping_address: z.string(),
  phone: z.string(),
  status: OrderStatusSchema,
  subtotal: z.number(),
  delivery_fee: z.number(),
  total: z.number(),
  payment_method: paymentMethodSchema,
  payment_status: z.enum(['pending', 'paid', 'failed', 'refunded']),
  /** Paid online before the order counts. Orders from before this rule have none. */
  advance_amount: z.number().optional(),
  advance_paid_at: z.string().nullable().optional(),
  /** When the buyer was emailed the receipt. */
  receipt_sent_at: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string().optional(),
  items: z.array(OrderItemSchema).optional(),
});
export type ShopOrder = z.infer<typeof ShopOrderSchema>;

/** What anyone with the order number and mobile number may see: no name, address, phone or email. */
export type TrackedOrder = Pick<
  ShopOrder,
  | 'id'
  | 'code'
  | 'status'
  | 'delivery_fee'
  | 'total'
  | 'payment_method'
  | 'payment_status'
  | 'advance_amount'
  | 'advance_paid_at'
  | 'created_at'
> & {
  items?: Array<
    Pick<OrderItem, 'id' | 'quantity' | 'unit_price'> & {
      product?: Pick<Product, 'name_bn' | 'name_en'> | null;
    }
  >;
};
