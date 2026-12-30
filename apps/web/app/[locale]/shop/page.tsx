'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { ProductList, ShopHero } from '../../../features/shop';
import { useSession } from '../../../hooks/useSession';
import { useLiveData } from '../../../hooks/useLiveData';
import { LoadGate } from '../../../components/LoadGate';
import { PageHeading, useWorkRole } from '../../../components/dashboard';
import { demoWork } from '../../../lib/demoWork';
import {
  createGuestShopOrder,
  createShopOrder,
  getProducts,
  getShopNames,
  type ShopName,
} from '@pranora/api';
import type { Product, CreateShopOrderInput, ProductCategory } from '@pranora/validation';

interface Catalog {
  products: Product[];
  shops: ShopName[];
  /** Example products, which nobody can order. */
  areSamples?: boolean;
}

export default function ShopCatalogPage() {
  const { t } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const isOwnShop = useWorkRole() !== null;
  const [category, setCategory] = useState<ProductCategory | 'all'>('all');
  const catalogRef = useRef<HTMLElement>(null);
  const [{ products, shops, areSamples }, , loadState] = useLiveData<Catalog>(
    async (client) => {
      const products = await getProducts(client);
      // Until a shop sells something, visitors see marked examples. The first real product replaces them.
      if (products.length === 0 && !isOwnShop) {
        return { products: await getProducts(null), shops: [], areSamples: true };
      }
      return { products, shops: await getShopNames(client, products.map((product) => product.provider_id)) };
    },
    {
      empty: { products: [], shops: [] },
      sample: async () => {
        const products = await getProducts(null);
        if (!isOwnShop) return { products, shops: [] };
        // The shop demo also shows what was just changed on its products page
        const own = demoWork().products;
        return {
          products: [
            ...own.filter((product) => product.is_active),
            ...products.filter((product) => !own.some((row) => row.id === product.id)),
          ],
          shops: [],
        };
      },
      deps: [isOwnShop],
      requireAuth: false,
    }
  );

  const handlePlaceOrder = (orderInput: CreateShopOrderInput, guestEmail?: string) =>
    needsSignIn
      ? createGuestShopOrder(orderInput, guestEmail!)
      : createShopOrder(isLive ? supabase : null, orderInput);

  // MAP P1.5: a shop card on the map deep-links here with ?provider=&shop= so the
  // catalog can focus on that shop. Read from the URL (not useSearchParams) to
  // match the map page and avoid a Suspense boundary during static rendering.
  const [focusProviderId, setFocusProviderId] = useState<string | null>(null);
  const [focusShopName, setFocusShopName] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    setFocusProviderId(sp.get('provider'));
    setFocusShopName(sp.get('shop'));
  }, []);

  const catalog = (
    <LoadGate state={loadState}>
      <ProductList
        products={products}
        shops={shops}
        areSamples={areSamples}
        onPlaceOrder={handlePlaceOrder}
        focusProviderId={focusProviderId}
        focusShopName={focusShopName}
        category={category}
        onCategoryChange={setCategory}
      />
    </LoadGate>
  );

  if (isOwnShop) {
    return (
      <>
        <PageHeading
          title={t('dash-work:vendor.shopPage.title')}
          text={t('dash-work:vendor.shopPage.text')}
        />
        {catalog}
      </>
    );
  }

  return (
    <div className="space-y-8 text-content-primary">
      <ShopHero
        onChoose={(chosen) => {
          setCategory(chosen);
          // The page's own scroll-behavior decides whether this is smooth
          catalogRef.current?.scrollIntoView();
        }}
      />

      {/* Product Catalog */}
      <section ref={catalogRef} className="scroll-mt-28">{catalog}</section>
    </div>
  );
}
