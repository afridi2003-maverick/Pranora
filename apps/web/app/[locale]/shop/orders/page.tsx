'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { OrderHistoryCard } from '../../../../features/shop';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { getMyOrders, cancelShopOrder } from '@pranora/api';
import type { ShopOrder } from '@pranora/validation';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

export default function ShopOrdersPage() {
  const { t, locale, isBangla } = useLocale();
  const { supabase, user, isLive } = useSession();
  const [cancelFailed, setCancelFailed] = useState(false);
  const [orders, setOrders, loadState] = useLiveData<ShopOrder[]>(
    (client) => getMyOrders(client, user!.id),
    { empty: [], sample: () => getMyOrders(null, DEMO_USER_ID) }
  );

  const handleCancelOrder = async (orderId: string, reason: string) => {
    setCancelFailed(false);
    try {
      await cancelShopOrder(isLive ? supabase : null, orderId, reason);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)));
    } catch {
      setCancelFailed(true);
    }
  };

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">
            <span>{isBangla ? 'আমার অর্ডারসমূহ' : 'My Orders'}</span>
          </h1>
          <p className="text-base text-content-secondary">
            {isBangla
              ? 'আপনার সকল অর্ডারের অগ্রগতি, ট্র্যাকিং ও হিস্ট্রি দেখুন।'
              : 'Track, view, and manage your pet store orders.'}
          </p>
        </div>

        <Link href={`/${locale}/shop`}>
          <Button variant="secondary">
            <span>{isBangla ? 'নতুন কেনাকাটা' : 'Continue Shopping'}</span>
          </Button>
        </Link>
      </div>

      {/* Orders list */}
      {cancelFailed && (
        <p role="alert" className="text-sm text-danger">
          {t('common:load.actionFailed')}
        </p>
      )}
      <LoadGate state={loadState}>
        {orders.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-stroke-subtle rounded-2xl p-8 space-y-3">
            <div className="w-16 h-16 rounded-full bg-app-elevated flex items-center justify-center mx-auto text-content-secondary">
              <span className="text-3xl">📦</span>
            </div>
            <h3 className="font-bold text-base text-content-primary">
              {isBangla ? 'কোনো অর্ডার পাওয়া যায়নি' : 'No orders found'}
            </h3>
            <p className="text-xs text-content-secondary max-w-sm mx-auto">
              {isBangla
                ? 'আপনি এখনও কোনো পণ্য অর্ডার করেননি। পেট শপ ব্রাউজ করুন এবং আপনার পোষা প্রাণীর জন্য পছন্দের সামগ্রী কিনুন।'
                : 'You have not placed any orders yet. Visit our shop to order pet food and supplies.'}
            </p>
            <Link href={`/${locale}/shop`}>
              <Button variant="primary" size="sm" className="mt-2">
                {isBangla ? 'কেনাকাটা শুরু করুন' : 'Start Shopping'}
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <OrderHistoryCard key={order.id} order={order} onCancelOrder={handleCancelOrder} />
            ))}
          </div>
        )}
      </LoadGate>
    </>
  );
}
