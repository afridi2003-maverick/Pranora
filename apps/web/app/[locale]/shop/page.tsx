'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Package, ShieldCheck, ShoppingBag, Truck, Wallet } from '@pranora/ui';
import { ProductList } from '../../../features/shop';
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
import type { Product, CreateShopOrderInput } from '@pranora/validation';

interface Catalog {
  products: Product[];
  shops: ShopName[];
  /** Example products, which nobody can order. */
  areSamples?: boolean;
}

export default function ShopCatalogPage() {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const isOwnShop = useWorkRole() !== null;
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

  const handlePlaceOrder = async (orderInput: CreateShopOrderInput, guestEmail?: string) => {
    if (needsSignIn) return createGuestShopOrder(orderInput, guestEmail!);
    return createShopOrder(isLive ? supabase : null, orderInput);
  };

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
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-green-600 to-green-700 rounded-3xl p-6 sm:p-10 text-white shadow-md relative overflow-hidden">
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-sm font-semibold">
            <ShoppingBag className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{isBangla ? 'প্রাণোরা পেট শপ' : 'Pranora Pet Shop'}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            {isBangla
              ? 'পোষা ও খামারের প্রাণীর খাবার, ওষুধ ও যত্ন'
              : 'Food, Care & Supplies for Pets and Farm Animals'}
          </h1>
          <p className="text-sm sm:text-base text-emerald-50 leading-relaxed">
            {isBangla
              ? 'ভেটেরিনারি অনুমোদিত খাদ্য ও ওষুধ সরাসরি আপনার দরজায়। ঢাকা সহ সারাদেশে দ্রুত হোম ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা।'
              : 'Veterinarian verified nutrition, healthcare essentials and toys delivered right to your doorstep across Bangladesh with COD.'}
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link href={`/${locale}/shop/orders`}>
              <Button
                variant="secondary"
                size="sm"
                className="bg-white/10 text-white border-white/40 hover:bg-white/20"
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                {isBangla ? 'আমার অর্ডারসমূহ' : 'My Orders'}
              </Button>
            </Link>
          </div>
        </div>

        {/* Value props badges */}
        <div className="mt-8 pt-6 border-t border-white/20 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {isBangla ? 'দ্রুত হোম ডেলিভারি (১-২ দিন)' : 'Fast Home Delivery (1-2 days)'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{isBangla ? '১০০% অরিজিনাল পণ্য' : '100% Genuine Products'}</span>
          </div>
          <div className="flex items-center gap-2 col-span-2 sm:col-span-1">
            <Wallet className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{isBangla ? 'ক্যাশ অন ডেলিভারি ও বিকাশ' : 'Cash on Delivery & bKash'}</span>
          </div>
        </div>
      </div>

      {/* Product Catalog */}
      <section>{catalog}</section>
    </div>
  );
}
