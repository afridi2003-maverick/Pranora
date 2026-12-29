'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { OrderHistoryCard } from '../../../../features/shop';
import { useOnlinePayment } from '../../../../hooks/useOnlinePayment';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { EmptyState, PageHeading } from '../../../../components/dashboard';
import { getMyOrders, cancelShopOrder } from '@pranora/api';
import type { ShopOrder } from '@pranora/validation';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

export default function ShopOrdersPage() {
  const { t, locale, isBangla } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { available, pay } = useOnlinePayment();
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
        <PageHeading
          title={isBangla ? 'আমার অর্ডারসমূহ' : 'My Orders'}
          text={
            isBangla
              ? 'আপনার সকল অর্ডারের অগ্রগতি, ট্র্যাকিং ও হিস্ট্রি দেখুন।'
              : 'Track, view, and manage your Pranora Shop orders.'
          }
        />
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
          <EmptyState
            title={isBangla ? 'কোনো অর্ডার পাওয়া যায়নি' : 'No orders found'}
            text={
              isBangla
                ? 'আপনি এখনও কোনো পণ্য অর্ডার করেননি। প্রাণোরা শপ থেকে পছন্দের সামগ্রী কিনুন।'
                : 'You have not placed any orders yet. Visit our shop to order pet food and supplies.'
            }
            action={
              <Link href={`/${locale}/shop`}>
                <Button>{isBangla ? 'কেনাকাটা শুরু করুন' : 'Start Shopping'}</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <OrderHistoryCard
                key={order.id}
                order={order}
                onCancelOrder={handleCancelOrder}
                onPayAdvance={available ? (orderId, method) => pay({ orderId, advance: true }, method) : undefined}
              />
            ))}
          </div>
        )}
      </LoadGate>
    </>
  );
}
