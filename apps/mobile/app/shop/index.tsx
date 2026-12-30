import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  createGuestShopOrder,
  createShopOrder,
  getProducts,
  getShopNames,
  GUEST_ORDER_MESSAGES,
  GuestOrderError,
  MOCK_SHOP_PRODUCTS,
  type ShopName,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import type { Product } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { ProductList, type PlacedOrder } from '../../features/shop';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { isOnlinePaymentOn, openAdvancePayment } from '../../lib/advance-payment';
import { apiBaseUrl } from '../../lib/auth-api';

interface Catalog {
  products: Product[];
  shops: ShopName[];
}

export default function ShopScreen() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { supabase, user, profile } = useSession();
  const isGuest = !!supabase && !user;
  const [isPaymentOff, setIsPaymentOff] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    isOnlinePaymentOn()
      .then((on) => setIsPaymentOff(!on))
      .catch((error) => console.error('Could not check online payment', error));
  }, [supabase]);
  // A link can open one shop with ?provider=&shop=
  const { provider, shop } = useLocalSearchParams<{ provider?: string; shop?: string }>();

  const [{ products, shops }, state] = useLiveData<Catalog>(
    async (client) => {
      const products = await getProducts(client);
      return { products, shops: await getShopNames(client, products.map((product) => product.provider_id)) };
    },
    { empty: { products: [], shops: [] }, sample: { products: MOCK_SHOP_PRODUCTS, shops: [] }, requireAuth: false }
  );

  const explain = (error: unknown) => {
    const message = error instanceof Error ? error.message : '';
    if (/insufficient stock|not available/i.test(message)) return t('services:shop.outOfStockNow');
    if (/not taking orders/i.test(message)) return t('services:shop.shopClosed');
    // The order may have been saved even though the answer did not arrive
    return t('services:shop.orderUnsure');
  };

  return (
    <LoadGate state={state}>
      <ProductList
        products={products}
        shops={shops}
        phone={profile?.phone ?? user?.phone ?? ''}
        isGuest={isGuest}
        isPaymentOff={isPaymentOff}
        onPayAdvance={async (orderId, clientRef, method) => {
          // The demo has nothing to pay
          if (!supabase) return;
          await openAdvancePayment(supabase, { orderId, ...(isGuest && { clientRef }) }, method, locale);
        }}
        onPlaceOrder={async (input, guestEmail) => {
          if (isGuest) {
            try {
              const order = await createGuestShopOrder(input, guestEmail!, apiBaseUrl());
              state.refresh();
              return { order };
            } catch (error) {
              return { error: t(GUEST_ORDER_MESSAGES[error instanceof GuestOrderError ? error.code : 'failed']) };
            }
          }
          const result: { order?: PlacedOrder } = {};
          const { error } = await state.save(async (client) => {
            result.order = await createShopOrder(client, input);
          }, explain);
          return { ...result, error };
        }}
        onOpenOrders={(code) =>
          router.push((isGuest ? { pathname: '/shop/track', params: code ? { code } : {} } : '/shop/orders') as never)
        }
        isRefreshing={state.refreshing}
        onRefresh={state.refresh}
        focusProviderId={provider}
        focusShopName={shop}
      />
    </LoadGate>
  );
}
