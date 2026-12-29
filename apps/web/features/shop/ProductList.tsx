'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ShopName } from '@pranora/api';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import { Button, Modal, Search, ShoppingBag } from '@pranora/ui';
import { EmptyState, FilterTabs } from '../../components/dashboard';
import { SHOP_ANIMALS, type Product, type ShopAnimal } from '@pranora/validation';
import { ProductCard } from './ProductCard';
import { ProductDetails } from './ProductDetails';
import { CartDrawer } from './CartDrawer';
import { CheckoutModal } from './CheckoutModal';
import type { CartItem, CreateShopOrderInput, ProductCategory } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { saveCart, takeCart } from '../../lib/shopCart';

interface ProductListProps {
  products: Product[];
  shops: ShopName[];
  /** Example products: marked as such, and without a buy button. */
  areSamples?: boolean;
  onPlaceOrder?: (orderInput: CreateShopOrderInput) => Promise<{
    order_id: string;
    order_code: string;
    total: number;
    payment_method: string;
  }>;
  /** MAP P1.5: provider to focus the catalog on when arriving from a map shop card. */
  focusProviderId?: string | null;
  /** Display name of the focused shop, for the banner. */
  focusShopName?: string | null;
  category: ProductCategory | 'all';
  onCategoryChange: (category: ProductCategory | 'all') => void;
}

export function ProductList({ products, shops, areSamples = false, onPlaceOrder, focusProviderId, focusShopName, category, onCategoryChange }: ProductListProps) {
  const { isBangla, locale, t } = useLocale();
  const router = useRouter();
  const { isAuthenticated, needsSignIn } = useSession();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecies, setSelectedSpecies] = useState<'all' | ShopAnimal>('all');

  // MAP P1.5: when deep-linked from a map shop card, focus the catalog on that
  // provider so the cart + checkout target the right shop. The user can clear it.
  const [focusCleared, setFocusCleared] = useState(false);
  const activeFocusProvider = !focusCleared && focusProviderId ? focusProviderId : null;
  const focusHasProducts = activeFocusProvider
    ? products.some((p) => p.provider_id === activeFocusProvider)
    : false;
  const sourceProducts = focusHasProducts
    ? products.filter((p) => p.provider_id === activeFocusProvider)
    : products;

  const clearFocus = () => {
    setFocusCleared(true);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  /** A product from another shop, waiting for the person to choose. */
  const [otherShopProduct, setOtherShopProduct] = useState<Product | null>(null);
  const [openProduct, setOpenProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [_lastOrderCode, setLastOrderCode] = useState<string | null>(null);

  // Back from signing up: the same cart, straight to the checkout
  useEffect(() => {
    if (!isAuthenticated) return;
    const kept = takeCart();
    const items = products.flatMap((product) => {
      const quantity = Math.min(kept?.[product.id] ?? 0, product.stock);
      return quantity > 0 ? [{ product, quantity }] : [];
    });
    if (items.length === 0) return;
    setCartItems(items);
    setIsCheckoutOpen(true);
  }, [isAuthenticated, products]);

  // Filter products
  const filteredProducts = sourceProducts.filter((p) => {
    if (category !== 'all' && p.category !== category) return false;
    if (selectedSpecies !== 'all' && !p.species.includes(selectedSpecies)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchBn = p.name_bn.toLowerCase().includes(q) || (p.description_bn && p.description_bn.toLowerCase().includes(q));
      const matchEn = p.name_en.toLowerCase().includes(q) || (p.description_en && p.description_en.toLowerCase().includes(q));
      if (!matchBn && !matchEn) return false;
    }
    return true;
  });

  const categories: { id: ProductCategory | 'all'; labelBn: string; labelEn: string }[] = [
    { id: 'all', labelBn: 'সকল পণ্য', labelEn: 'All Products' },
    { id: 'food', labelBn: 'খাবার', labelEn: 'Food' },
    { id: 'medicine', labelBn: 'ওষুধ', labelEn: 'Medicine' },
    { id: 'accessories', labelBn: 'এক্সেসরিজ', labelEn: 'Accessories' },
    { id: 'toys', labelBn: 'খেলনা', labelEn: 'Toys' },
    { id: 'hygiene', labelBn: 'পরিচ্ছন্নতা', labelEn: 'Hygiene' },
  ];

  const shopName = (id: string) => {
    const shop = shops.find((row) => row.id === id);
    return shop ? pickLocale(shop as unknown as Record<string, unknown>, 'name', locale) : '';
  };

  const handleAddToCart = (product: Product) => {
    // An order goes to one shop, and the database refuses products from another
    if (cartItems.some((item) => item.product.provider_id !== product.provider_id)) {
      setOpenProduct(null);
      setOtherShopProduct(product);
      return;
    }
    setCartItems((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      handleRemoveItem(productId);
      return;
    }
    setCartItems((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      )
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const totalCartCount = cartItems.reduce((acc, it) => acc + it.quantity, 0);
  const totalCartPrice = cartItems.reduce((acc, it) => {
    const price = it.product.sale_price ?? it.product.price;
    return acc + price * it.quantity;
  }, 0);

  const handleConfirmOrder = async (orderInput: CreateShopOrderInput) => {
    if (onPlaceOrder) {
      return await onPlaceOrder(orderInput);
    }
    // Fallback demo order
    return {
      order_id: 'mock-ord-1',
      order_code: `PR-ORD-261127-${Math.floor(1000 + Math.random() * 9000)}`,
      total: orderInput.delivery_fee + totalCartPrice,
      payment_method: orderInput.payment_method,
    };
  };

  return (
    <div className="space-y-6">
      {areSamples && (
        <p role="note" className="rounded-2xl border border-stroke-active bg-app-tinted px-4 py-3 text-base text-content-primary">
          {t('services:shop.sampleNote')}
        </p>
      )}

      {/* MAP P1.5: shop focus banner when deep-linked from the map */}
      {activeFocusProvider && (
        <div className="flex items-center justify-between gap-3 bg-app-tinted border border-stroke-active rounded-2xl px-4 py-3 text-sm">
          <div className="flex items-center gap-2 text-content-primary font-bangla">
            <span><ShoppingBag className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>
              {focusHasProducts
                ? isBangla
                  ? `${focusShopName || 'নির্বাচিত দোকান'} থেকে অর্ডার করছেন`
                  : `Ordering from ${focusShopName || 'the selected shop'}`
                : isBangla
                  ? `${focusShopName || 'নির্বাচিত দোকানের'} পণ্য শীঘ্রই আসছে — এখন সম্পূর্ণ ক্যাটালগ দেখানো হচ্ছে`
                  : `${focusShopName || 'This shop'}'s items are coming soon — showing the full catalog for now`}
            </span>
          </div>
          <button
            type="button"
            onClick={clearFocus}
            className="shrink-0 text-xs font-bangla font-semibold text-accent hover:underline"
          >
            {isBangla ? 'সব দোকান' : 'All shops'}
          </button>
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-app-card border border-stroke-subtle rounded-2xl p-4 shadow-sm flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Search input */}
        <div className="relative w-full md:w-80">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-content-secondary">
            <Search className="h-4 w-4" aria-hidden="true" />
          </span>
          <input
            type="search"
            aria-label={isBangla ? 'পণ্য খুঁজুন' : 'Search products'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isBangla ? 'খাবার, ওষুধ বা খেলনা খুঁজুন...' : 'Search feed, medicine, supplies...'}
            className="w-full min-h-[48px] pl-9 pr-3 py-2 text-base bg-app-elevated border border-stroke-subtle rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-content-primary"
          />
        </div>

        {/* Species selector buttons */}
        <FilterTabs
          label={t('services:shop.animal')}
          options={[
            { value: 'all', label: t('services:shop.allAnimals') },
            ...SHOP_ANIMALS.map((animal) => ({ value: animal, label: t(`pets:species.${animal}`) })),
          ]}
          value={selectedSpecies}
          onChange={setSelectedSpecies}
        />
      </div>

      <FilterTabs
        label={isBangla ? 'পণ্যের ধরন' : 'Category'}
        options={categories.map((cat) => ({
          value: cat.id,
          label: isBangla ? cat.labelBn : cat.labelEn,
        }))}
        value={category}
        onChange={onCategoryChange}
      />

      {/* Products Grid */}
      {filteredProducts.length === 0 ? (
        <EmptyState
          title={isBangla ? 'কোনো পণ্য খুঁজে পাওয়া যায়নি' : 'No products found'}
          text={
            isBangla
              ? 'অন্য শব্দ বা ফিল্টার দিয়ে আবার চেষ্টা করুন।'
              : 'Try adjusting your search query or selected category.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((prod) => {
            const inCart = cartItems.find((it) => it.product.id === prod.id)?.quantity ?? 0;
            return (
              <ProductCard
                key={prod.id}
                product={prod}
                shopName={shopName(prod.provider_id)}
                onAddToCart={areSamples ? undefined : handleAddToCart}
                onOpen={setOpenProduct}
                cartQuantity={inCart}
              />
            );
          })}
        </div>
      )}

      {/* Floating Cart Trigger Pill */}
      {totalCartCount > 0 && (
        <div className="fixed bottom-24 left-4 z-40 md:bottom-6 md:left-auto md:right-6">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-3 bg-green-600 text-white px-5 py-3 rounded-full shadow-lg hover:shadow-xl hover:bg-primary/95 transition-all"
          >
            <div className="relative">
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              <span className="absolute -top-2 -right-2 bg-app-card text-accent text-sm font-bold h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center">
                {formatNumber(totalCartCount, locale)}
              </span>
            </div>
            <div className="text-left">
              <div className="text-sm font-medium opacity-90">
                {isBangla ? 'কার্ট দেখুন' : 'View Cart'}
              </div>
              <div className="text-sm font-bold">
                {formatCurrency(totalCartPrice, locale)}
              </div>
            </div>
          </button>
        </div>
      )}

      {openProduct && (
        <ProductDetails
          product={openProduct}
          shopName={shopName(openProduct.provider_id)}
          cartQuantity={cartItems.find((it) => it.product.id === openProduct.id)?.quantity ?? 0}
          onAddToCart={areSamples ? undefined : handleAddToCart}
          onClose={() => setOpenProduct(null)}
        />
      )}

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          if (needsSignIn) {
            saveCart(Object.fromEntries(cartItems.map((item) => [item.product.id, item.quantity])));
            router.push(`/${locale}/shop/signup`);
            return;
          }
          setIsCheckoutOpen(true);
        }}
      />

      <Modal
        isOpen={otherShopProduct !== null}
        onClose={() => setOtherShopProduct(null)}
        title={t('services:shop.otherShopTitle')}
        variant="center"
        className="max-w-md w-full"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setOtherShopProduct(null)}>
              {t('services:shop.keepCart')}
            </Button>
            <Button
              onClick={() => {
                if (otherShopProduct) setCartItems([{ product: otherShopProduct, quantity: 1 }]);
                setOtherShopProduct(null);
              }}
            >
              {t('services:shop.newCart')}
            </Button>
          </div>
        }
      >
        <p className="text-base text-content-secondary">{t('services:shop.otherShopText')}</p>
      </Modal>

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cartItems}
        providerId={cartItems[0]?.product.provider_id ?? ''}
        onConfirmOrder={handleConfirmOrder}
        onOrderSuccess={(code) => {
          setLastOrderCode(code);
          setCartItems([]);
        }}
      />
    </div>
  );
}
