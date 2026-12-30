// packages/api/src/shop/index.ts
// Owner: Brehat (@brihoth) | Sprint: S7 | Task: SVC-SHOP
// Pet shop catalog, orders, and order items with Cash on Delivery & online payment support

import type { TypedSupabaseClient } from '../client';
import type {
  Product,
  ProductFilter,
  CreateShopOrderInput,
  ShopOrder,
} from '@pranora/validation';

export * from './address.ts';
export * from './adminOrders.ts';
export * from './advance.ts';
export * from './deliveryPlace.ts';
export * from './guestOrder.ts';
export * from './vendor.ts';
export * from './vendorRules.ts';

export const MOCK_SHOP_PRODUCTS: Product[] = [
  {
    id: 'a0000000-0000-0000-0000-000000000001',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'রয়্যাল ক্যানিন ম্যাক্সি অ্যাডাল্ট ডগ ফুড (১৫ কেজি)',
    name_en: 'Royal Canin Maxi Adult Dry Dog Food (15kg)',
    description_bn: 'প্রাপ্তবয়স্ক মাঝারি ও বড় জাতের কুকুরের সম্পূর্ণ সুষম পুষ্টিকর ড্রাই ফুড। হাড় ও জয়েন্ট সুরক্ষায় কার্যকরী।',
    description_en: 'Balanced complete nutrition for adult large breed dogs. Formulated for digestive health and joint support.',
    category: 'food',
    species: ['dog'],
    price: 9800,
    sale_price: 9200,
    stock: 24,
    images: ['https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000002',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'হুইস্কাস ওশান ফিশ ক্যাট ফুড (৩ কেজি)',
    name_en: 'Whiskas Ocean Fish Adult Cat Food (3kg)',
    description_bn: 'বিড়ালের পছন্দের সুস্বাদু সামুদ্রিক মাছের স্বাদযুক্ত ড্রাই ফুড। লোম উজ্জ্বল রাখে ও চোখের দৃষ্টি ভালো রাখে।',
    description_en: 'Delicious ocean fish flavor for healthy skin, shiny coat, and clear eyesight in adult cats.',
    category: 'food',
    species: ['cat'],
    price: 1850,
    sale_price: 1720,
    stock: 45,
    images: ['https://images.unsplash.com/photo-1596854331442-3cf47265cefb?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000003',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'ফ্রন্টলাইন প্লাস ফ্লিয়া ও টিক ড্রপস (কুকুর)',
    name_en: 'Frontline Plus Flea & Tick Spot-on for Dogs',
    description_bn: 'উকুন, আঠালি ও মাছি থেকে দ্রুত মুক্তির জন্য ভেটেরিনারি চিকিৎসকদের বিশ্বস্ত স্পট-অন ড্রপ।',
    description_en: 'Fast-acting, long-lasting treatment and prevention of flea and tick infestations.',
    category: 'medicine',
    species: ['dog'],
    price: 1450,
    sale_price: null,
    stock: 30,
    images: ['https://images.unsplash.com/photo-1793539267097-b89df3a3298a?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000004',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'বেন্টোনাইট সুবাসিত ক্যাট লিটার (১০ লিটার)',
    name_en: 'Lavender Scented Clumping Cat Litter (10L)',
    description_bn: 'তাত্ক্ষণিক দলা পাকানো প্রিমিয়াম বেন্টোনাইট ক্যাট লিটার। দুর্গন্ধ দূর করে ও পরিষ্কার করা সহজ।',
    description_en: 'Instant clumping natural bentonite clay cat litter with light lavender scent and 99% dust free.',
    category: 'hygiene',
    species: ['cat'],
    price: 850,
    sale_price: 780,
    stock: 50,
    images: ['https://images.unsplash.com/photo-1727510160238-3c17eb5e6120?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000005',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'অ্যাডজাস্টেবল রিফ্লেক্টিভ ডগ হারনেস ও লিশ সেট',
    name_en: 'Adjustable Reflective Dog Harness with Leash',
    description_bn: 'রাতে হাঁটার জন্য নিরাপদ রিফ্লেক্টিভ স্ট্র্যাপ এবং সহজে নিয়ন্ত্রণযোগ্য আরামদায়ক ডগ হারনেস।',
    description_en: 'Breathable mesh chest harness with 3M reflective threads and sturdy leash attachment.',
    category: 'accessories',
    species: ['dog'],
    price: 1200,
    sale_price: 990,
    stock: 18,
    images: ['https://images.unsplash.com/photo-1580129518863-f00fcf1d6e68?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000006',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'বিড়ালের পালকের টিজার খেলনা',
    name_en: 'Cat Feather Teaser Wand',
    description_bn: 'বিড়ালের চটপটে ভাব এবং মানসিক উদ্দীপনা বৃদ্ধির জন্য মজাদার পালকের টিজার।',
    description_en: 'A wand with feathers on a string that keeps cats active.',
    category: 'toys',
    species: ['cat'],
    price: 450,
    sale_price: 380,
    stock: 35,
    images: ['https://images.unsplash.com/photo-1638826595775-e2eae86cda8e?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000007',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'অ্যালোভেরা ও নিম অর্গানিক পেট শ্যাম্পু (৫০০ মিলি)',
    name_en: 'Organic Aloe & Neem Pet Shampoo (500ml)',
    description_bn: 'কুকুর ও বিড়ালের ত্বকের চুলকানি দূর করতে ভেষজ নিম ও ময়েশ্চারাইজিং অ্যালোভেরা শ্যাম্পু।',
    description_en: 'Soothes itchy skin, deep cleans fur naturally, and prevents fungal or bacterial irritation.',
    category: 'hygiene',
    species: ['dog', 'cat'],
    price: 650,
    sale_price: 590,
    stock: 40,
    images: ['https://images.unsplash.com/photo-1647002380358-fc70ed2f04e0?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000008',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'ক্যাটাভিট মাল্টিভিটামিন জেল সাপ্লিমেন্ট (১০০ গ্রাম)',
    name_en: 'Catavit Multi-Vitamin Nutritional Gel (100g)',
    description_bn: 'অসুস্থতা বা অপারেশনের পর দ্রুত রোগ প্রতিরোধ ক্ষমতা বৃদ্ধিতে প্রয়োজনীয় ভিটামিন ও মিনারেল জেল।',
    description_en: 'High calorie nutritional supplement paste for appetite stimulation and vitality.',
    category: 'medicine',
    species: ['cat'],
    price: 950,
    sale_price: null,
    stock: 22,
    images: ['https://images.unsplash.com/photo-1712168044214-f5a272c23a5b?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  // Farm animals
  {
    id: 'a0000000-0000-0000-0000-000000000009',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'গাভীর সুষম দানাদার খাদ্য (২৫ কেজি)',
    name_en: 'Balanced Dairy Cow Feed (25kg)',
    description_bn: 'দুধের গাভীর জন্য ভুট্টা, গমের ভুসি ও খৈল দিয়ে তৈরি দানাদার খাদ্য।',
    description_en: 'Pellet feed for milking cows, made with maize, wheat bran and oil cake.',
    category: 'food',
    species: ['cow'],
    price: 1450,
    sale_price: 1380,
    stock: 40,
    images: ['https://images.unsplash.com/photo-1652720539723-545c3402d322?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000010',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'গরু-ছাগলের খনিজ লবণ (২ কেজি)',
    name_en: 'Mineral Salt for Cattle and Goats (2kg)',
    description_bn: 'দানাদার প্রাকৃতিক খনিজ লবণ। খাবারের সঙ্গে মিশিয়ে বা চাটার জন্য পাত্রে দেওয়া যায়।',
    description_en: 'Natural mineral salt in chunks. Mix it with feed or leave it in a bowl to lick.',
    category: 'food',
    species: ['cow', 'goat'],
    price: 320,
    sale_price: null,
    stock: 60,
    images: ['https://images.unsplash.com/photo-1629285464605-8e6493153fdb?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000011',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'গরুর কৃমিনাশক বোলাস (১০টি)',
    name_en: 'Cattle Deworming Bolus (10 pcs)',
    description_bn: 'গরুর কৃমির ওষুধ। মাত্রা পশু চিকিৎসক ঠিক করে দেবেন।',
    description_en: 'Deworming tablets for cattle. A vet decides the dose.',
    category: 'medicine',
    species: ['cow'],
    price: 450,
    sale_price: null,
    stock: 35,
    images: ['https://images.unsplash.com/photo-1550572017-26b5655c1e8c?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: true,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000012',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'স্টেইনলেস স্টিলের দুধের বালতি (১০ লিটার)',
    name_en: 'Stainless Steel Milking Bucket (10L)',
    description_bn: 'দুধ দোহনের মজবুত বালতি। সহজে পরিষ্কার করা যায়।',
    description_en: 'A strong bucket for milking that is easy to clean.',
    category: 'accessories',
    species: ['cow', 'goat'],
    price: 1250,
    sale_price: 1150,
    stock: 18,
    images: ['https://images.unsplash.com/photo-1719567357864-de5ec41892fe?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000013',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'ছাগলের দানাদার খাদ্য (১০ কেজি)',
    name_en: 'Goat Pellet Feed (10kg)',
    description_bn: 'বাড়ন্ত ছাগল ও খাসির প্রতিদিনের সুষম খাবার।',
    description_en: 'Balanced daily feed for growing goats.',
    category: 'food',
    species: ['goat'],
    price: 680,
    sale_price: null,
    stock: 30,
    images: ['https://images.unsplash.com/photo-1658086232798-371a6b8eb0c6?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000014',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'ছাগলের ভিটামিন ও মিনারেল সিরাপ (৫০০ মিলি)',
    name_en: 'Goat Vitamin and Mineral Syrup (500ml)',
    description_bn: 'ছাগলের খাবারের সঙ্গে দেওয়ার ভিটামিন ও মিনারেল।',
    description_en: 'Vitamins and minerals to give with a goat\'s feed.',
    category: 'medicine',
    species: ['goat'],
    price: 390,
    sale_price: 350,
    stock: 25,
    images: ['https://images.unsplash.com/photo-1596470663178-dc2df28026f7?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000015',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'লেয়ার মুরগির খাদ্য (২৫ কেজি)',
    name_en: 'Layer Chicken Feed (25kg)',
    description_bn: 'ডিম পাড়া মুরগির জন্য ক্যালসিয়ামসহ সুষম খাবার।',
    description_en: 'Balanced feed with calcium for laying hens.',
    category: 'food',
    species: ['poultry'],
    price: 1650,
    sale_price: 1590,
    stock: 50,
    images: ['https://images.unsplash.com/photo-1567326619821-2664df9c48da?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000016',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'মুরগির খাবারের পাত্র (৫ কেজি)',
    name_en: 'Hanging Chicken Feeder (5kg)',
    description_bn: 'ঝুলিয়ে রাখার খাবারের পাত্র। খাবার কম নষ্ট হয়।',
    description_en: 'A hanging feeder that wastes less feed.',
    category: 'accessories',
    species: ['poultry'],
    price: 420,
    sale_price: null,
    stock: 28,
    images: ['https://images.unsplash.com/photo-1569466593977-94ee7ed02ec9?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000017',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'হাঁসের খাদ্য (১০ কেজি)',
    name_en: 'Duck Feed (10kg)',
    description_bn: 'ডিম ও মাংসের হাঁসের প্রতিদিনের খাবার।',
    description_en: 'Daily feed for ducks kept for eggs or meat.',
    category: 'food',
    species: ['poultry'],
    price: 720,
    sale_price: null,
    stock: 32,
    images: ['https://images.unsplash.com/photo-1781435177978-5d5bd5029fc5?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
  {
    id: 'a0000000-0000-0000-0000-000000000018',
    provider_id: 'c0000000-0000-0000-0000-000000000001',
    name_bn: 'খামারের জীবাণুনাশক (১ লিটার)',
    name_en: 'Farm Shed Disinfectant (1L)',
    description_bn: 'গোয়াল, খোঁয়াড় ও খাঁচা পরিষ্কারের জীবাণুনাশক। পানিতে মিশিয়ে ব্যবহার করুন।',
    description_en: 'For cleaning sheds, pens and coops. Mix with water before use.',
    category: 'hygiene',
    species: ['cow', 'goat', 'poultry'],
    price: 550,
    sale_price: 499,
    stock: 45,
    images: ['https://images.unsplash.com/photo-1550963295-019d8a8a61c5?w=500&auto=format&fit=crop&q=60'],
    requires_prescription: false,
    is_active: true,
  },
];

const mockStockOverrides = new Map<string, number>();
const mockOrderItemsMap = new Map<string, Array<{ product_id: string; quantity: number }>>();

function generateValidUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Date.now().toString(16).padStart(12, '0').slice(-12);
}

function withMockStock(product: Product): Product {
  return {
    ...product,
    stock: mockStockOverrides.get(product.id) ?? product.stock,
  };
}

/**
 * Fetch products with optional filtering (category, species, search query).
 */
export async function getProducts(
  client: TypedSupabaseClient | null,
  filter?: ProductFilter
): Promise<Product[]> {
  let results: Product[];

  if (client) {
    const { data, error } = await client
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Failed to load products: ${error.message}`);
    results = (data ?? []) as Product[];
  } else {
    results = MOCK_SHOP_PRODUCTS.map(withMockStock);
  }

  if (filter?.category) {
    results = results.filter((p) => p.category === filter.category);
  }

  if (filter?.species) {
    results = results.filter((p) => p.species.includes(filter.species!));
  }

  if (filter?.inStockOnly) {
    results = results.filter((p) => p.stock > 0);
  }

  if (filter?.minPrice !== undefined) {
    results = results.filter((p) => (p.sale_price ?? p.price) >= filter.minPrice!);
  }

  if (filter?.maxPrice !== undefined) {
    results = results.filter((p) => (p.sale_price ?? p.price) <= filter.maxPrice!);
  }

  if (filter?.query) {
    const q = filter.query.toLowerCase();
    results = results.filter(
      (p) =>
        p.name_bn.toLowerCase().includes(q) ||
        p.name_en.toLowerCase().includes(q) ||
        (p.description_bn && p.description_bn.toLowerCase().includes(q)) ||
        (p.description_en && p.description_en.toLowerCase().includes(q))
    );
  }

  return results;
}

/**
 * Fetch a single product by ID.
 */
export async function getProductById(
  client: TypedSupabaseClient | null,
  id: string
): Promise<Product | null> {
  if (client) {
    const { data, error } = await client.from('products').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`Failed to load the product: ${error.message}`);
    return (data as Product | null) ?? null;
  }

  const found = MOCK_SHOP_PRODUCTS.find((p) => p.id === id);
  return found ? withMockStock(found) : null;
}

export interface ShopName {
  id: string;
  name_bn: string | null;
  name_en: string | null;
}

/** The names of the shops that sell these products. */
export async function getShopNames(client: TypedSupabaseClient, providerIds: string[]): Promise<ShopName[]> {
  const ids = [...new Set(providerIds)];
  if (ids.length === 0) return [];
  const { data, error } = await client.from('providers').select('id, name_bn, name_en').in('id', ids);
  if (error) throw new Error(`Failed to load the shops: ${error.message}`);
  return (data ?? []) as ShopName[];
}

/**
 * Creates a new shop order via RPC or fallback mock.
 */
export async function createShopOrder(
  client: TypedSupabaseClient | null,
  input: CreateShopOrderInput
): Promise<{
  success: boolean;
  order_id: string;
  order_code: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  payment_status: string;
  status: string;
}> {
  if (client) {
    const { data, error } = await client.rpc('create_shop_order', {
      p_provider_id: input.provider_id,
      p_address_id: input.address_id ?? null,
      p_shipping_address: input.shipping_address,
      p_phone: input.phone,
      p_items: input.items,
      p_payment_method: input.payment_method as any,
      p_delivery_fee: input.delivery_fee,
      p_notes: input.notes ?? null,
      p_client_ref: input.client_ref ?? null,
    } as any);

    if (error) throw new Error(error.message || 'Failed to place shop order');
    return data as any;
  }

  // Fallback mock order creation with strict server-side stock & total checks
  if (!input.items || input.items.length === 0) {
    throw new Error('Order must contain at least one item.');
  }

  const now = new Date();
  const dateStr = now.toISOString().slice(2, 10).replace(/-/g, '');
  const randCode = Math.floor(1000 + Math.random() * 9000);
  const mockCode = `PR-ORD-${dateStr}-${randCode}`;
  const mockOrderId = generateValidUuid();

  // Aggregate quantities across duplicate product_id entries before checking stock
  const aggregatedQty = new Map<string, number>();
  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error('Item quantity must be at least 1.');
    }
    aggregatedQty.set(item.product_id, (aggregatedQty.get(item.product_id) ?? 0) + item.quantity);
  }

  let subtotal = 0;
  for (const [productId, totalQty] of aggregatedQty.entries()) {
    const baseProd = MOCK_SHOP_PRODUCTS.find((p) => p.id === productId && p.is_active);
    if (!baseProd) {
      throw new Error(`Product ${productId} is unavailable.`);
    }
    const currentStock = mockStockOverrides.get(productId) ?? baseProd.stock;
    if (totalQty > currentStock) {
      throw new Error(`Insufficient stock for ${baseProd.name_en} (available: ${currentStock}).`);
    }
    const unitPrice = baseProd.sale_price ?? baseProd.price;
    subtotal += unitPrice * totalQty;
  }

  // Deduct stock in isolated runtime override map without mutating MOCK_SHOP_PRODUCTS
  const orderedLines: Array<{ product_id: string; quantity: number }> = [];
  for (const [productId, totalQty] of aggregatedQty.entries()) {
    const baseProd = MOCK_SHOP_PRODUCTS.find((p) => p.id === productId);
    if (baseProd) {
      const currentStock = mockStockOverrides.get(productId) ?? baseProd.stock;
      mockStockOverrides.set(productId, Math.max(0, currentStock - totalQty));
      orderedLines.push({ product_id: productId, quantity: totalQty });
    }
  }
  mockOrderItemsMap.set(mockOrderId, orderedLines);

  const deliveryFee = Math.max(0, Number(input.delivery_fee ?? 60));
  const total = subtotal + deliveryFee;

  return {
    success: true,
    order_id: mockOrderId,
    order_code: mockCode,
    subtotal,
    delivery_fee: deliveryFee,
    total,
    payment_method: input.payment_method,
    payment_status: input.payment_method === 'cash' ? 'pending' : 'pending',
    status: 'placed',
  };
}

/**
 * Cancels a placed/confirmed order.
 */
export async function cancelShopOrder(
  client: TypedSupabaseClient | null,
  orderId: string,
  reason?: string
): Promise<{ success: boolean; order_id: string; status: string }> {
  if (client) {
    const { data, error } = await client.rpc('cancel_shop_order', {
      p_order_id: orderId,
      p_reason: reason ?? null,
    });

    if (error) throw new Error(error.message || 'Failed to cancel shop order');
    return data as any;
  }

  const prevLines = mockOrderItemsMap.get(orderId);
  if (prevLines) {
    for (const line of prevLines) {
      const baseProd = MOCK_SHOP_PRODUCTS.find((p) => p.id === line.product_id);
      if (baseProd) {
        const currentStock = mockStockOverrides.get(line.product_id) ?? baseProd.stock;
        mockStockOverrides.set(line.product_id, currentStock + line.quantity);
      }
    }
    mockOrderItemsMap.delete(orderId);
  }

  return {
    success: true,
    order_id: orderId,
    status: 'cancelled',
  };
}

/**
 * Get orders placed by a specific user.
 */
export async function getMyOrders(
  client: TypedSupabaseClient | null,
  userId: string
): Promise<ShopOrder[]> {
  if (client) {
    const { data, error } = await client
      .from('orders')
      .select(`
        *,
        order_items (
          id,
          order_id,
          product_id,
          quantity,
          unit_price,
          products (
            id,
            name_bn,
            name_en,
            images,
            category
          )
        )
      `)
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message || 'Failed to load orders');
    return (data ?? []).map((o: any) => ({
      ...o,
      items: (o.order_items || []).map((oi: any) => ({
        id: oi.id,
        order_id: oi.order_id,
        product_id: oi.product_id,
        quantity: oi.quantity,
        unit_price: Number(oi.unit_price),
        product: oi.products,
      })),
    })) as ShopOrder[];
  }

  // Return realistic mock orders for development
  return [
    {
      id: 'b1111111-1111-1111-1111-111111111111',
      code: 'PR-ORD-261125-4821',
      owner_id: userId,
      provider_id: 'c0000000-0000-0000-0000-000000000001',
      address_id: null,
      shipping_address: 'House 42, Road 11, Banani, Dhaka-1213',
      phone: '01711000111',
      status: 'shipped',
      subtotal: 3570,
      delivery_fee: 60,
      total: 3630,
      payment_method: 'cash',
      payment_status: 'pending',
      notes: 'Please call before delivery',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      items: [
        {
          id: 'item-1',
          order_id: 'b1111111-1111-1111-1111-111111111111',
          product_id: MOCK_SHOP_PRODUCTS[1]!.id,
          quantity: 2,
          unit_price: 1720,
          product: MOCK_SHOP_PRODUCTS[1]!,
        },
      ],
    },
    {
      id: 'b2222222-2222-2222-2222-222222222222',
      code: 'PR-ORD-261120-1934',
      owner_id: userId,
      provider_id: 'c0000000-0000-0000-0000-000000000001',
      address_id: null,
      shipping_address: 'Flat 4B, Green Road, Dhanmondi, Dhaka',
      phone: '01711000111',
      status: 'delivered',
      subtotal: 990,
      delivery_fee: 60,
      total: 1050,
      payment_method: 'bkash',
      payment_status: 'paid',
      notes: null,
      created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
      items: [
        {
          id: 'item-2',
          order_id: 'b2222222-2222-2222-2222-222222222222',
          product_id: MOCK_SHOP_PRODUCTS[4]!.id,
          quantity: 1,
          unit_price: 990,
          product: MOCK_SHOP_PRODUCTS[4]!,
        },
      ],
    },
  ];
}
