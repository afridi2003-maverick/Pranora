'use client';

import React, { useEffect, useState } from 'react';
import { trackShopOrder } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { normalizeBdPhoneInput, TrackOrderSchema, type TrackedOrder } from '@pranora/validation';
import { PageHeading } from '../../components/dashboard';
import { guestOrderRef, useOnlinePayment } from '../../hooks/useOnlinePayment';
import { OrderHistoryCard } from './OrderHistoryCard';

/** Shows one order to whoever has its number and mobile number. No account is needed. */
export function TrackOrder() {
  const { t } = useLocale();
  const { available, pay } = useOnlinePayment();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // The checkout passes the order number on. The mobile number never goes in an address.
  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get('code') ?? '');
  }, []);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOrder(null);
    const input = TrackOrderSchema.safeParse({ code, phone: normalizeBdPhoneInput(phone) });
    if (!input.success) {
      setError(t('services:shop.track.needed'));
      return;
    }
    setIsLoading(true);
    const result = await trackShopOrder(input.data);
    setIsLoading(false);
    if ('order' in result) setOrder(result.order);
    else setError(t(`services:shop.track.${result.problem}`));
  };

  // Only the device that placed the order can pay for it
  const clientRef = order && guestOrderRef(order.id);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
      <PageHeading title={t('services:shop.track.title')} text={t('services:shop.track.text')} />
      <Card>
        <form onSubmit={find} noValidate className="space-y-4">
          <Input
            label={t('services:shop.track.code')}
            placeholder="PR-ORD-261230-1A2B3C4D"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={40}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Input
            type="tel"
            label={t('services:shop.phone')}
            placeholder="017XXXXXXXX"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-base text-danger">
              {error}
            </p>
          )}
          <Button type="submit" isLoading={isLoading}>
            {t('services:shop.track.find')}
          </Button>
        </form>
      </Card>
      {order && (
        <OrderHistoryCard
          key={order.id}
          order={order}
          onPayAdvance={
            available && clientRef
              ? (orderId, method) => pay({ orderId, advance: true, clientRef }, method)
              : undefined
          }
        />
      )}
    </main>
  );
}
