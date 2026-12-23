'use client';

/**
 * apps/web/app/[locale]/checkout/callback/page.tsx
 * Task: PAY-2 — Payment result page
 * Owner: Afridi | Sprint: S7
 *
 * Shows the payment as the database has it. Nothing in the address decides the result.
 */

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { LoadGate } from '../../../../components/LoadGate';
import { useLiveData } from '../../../../hooks/useLiveData';
import { useOnlinePayment, type OnlineMethod } from '../../../../hooks/useOnlinePayment';

interface PaymentResult {
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  amount: number;
  method: OnlineMethod;
  booking_id: string | null;
  order_id: string | null;
}

const ICONS = { paid: '✅', pending: '⏳', cancelled: '⏸️', failed: '⚠️' } as const;

function PaymentResultContent() {
  const { t, locale } = useLocale();
  const params = useSearchParams();
  const tranId = params.get('tran_id') ?? '';
  const { available, pay } = useOnlinePayment();
  const [error, setError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  const [payment, , state] = useLiveData<PaymentResult | null>(
    async (client) => {
      const { data, error: loadError } = await client
        .from('payments' as never)
        .select('status, amount, method, booking_id, order_id')
        .eq('gateway_tran_id', tranId)
        .maybeSingle();
      if (loadError) throw loadError;
      return data as PaymentResult | null;
    },
    { empty: null, sample: null, deps: [tranId], requireAuth: true }
  );

  const outcome: keyof typeof ICONS =
    payment?.status === 'paid'
      ? 'paid'
      : payment?.status === 'pending' && params.get('result') === 'success'
        ? 'pending'
        : params.get('result') === 'cancelled'
          ? 'cancelled'
          : 'failed';

  const tryAgain = async () => {
    if (!payment) return;
    setError(null);
    setIsPaying(true);
    try {
      await pay(
        payment.booking_id ? { bookingId: payment.booking_id } : { orderId: payment.order_id! },
        payment.method
      );
    } catch (err) {
      console.error('Payment could not be started', err);
      setError(t('booking:online.startFailed'));
      setIsPaying(false);
    }
  };

  return (
    <main className="min-h-[75vh] flex items-center justify-center p-4">
      <LoadGate state={state}>
        <Card className="p-6 sm:p-8 max-w-md w-full text-center space-y-6 border-stroke-subtle">
          {!payment ? (
            <h1 className="text-xl font-bold text-content-primary">{t('booking:online.notFound')}</h1>
          ) : (
            <>
              <div className="text-5xl" aria-hidden="true">
                {ICONS[outcome]}
              </div>
              <div role="status">
                <h1 className="text-xl font-bold text-content-primary">
                  {t(`booking:online.${outcome}Title`)}
                </h1>
                <p className="text-sm text-content-secondary mt-1">
                  {t(`booking:online.${outcome}Text`)}
                </p>
              </div>
              <dl className="rounded-xl p-4 text-sm text-left space-y-2 border border-stroke-subtle bg-app-elevated">
                <div className="flex justify-between gap-3">
                  <dt className="text-content-secondary">{t('booking:online.transaction')}</dt>
                  <dd className="font-mono text-content-primary break-all text-right">{tranId}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-content-secondary">
                    {t(outcome === 'paid' ? 'booking:online.amountPaid' : 'booking:online.amountDue')}
                  </dt>
                  <dd className="font-bold text-content-primary">৳{payment.amount}</dd>
                </div>
              </dl>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-200">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2">
            {outcome === 'pending' && payment && (
              <Button variant="primary" size="lg" isFullWidth onClick={state.reload}>
                {t('booking:online.checkAgain')}
              </Button>
            )}
            {(outcome === 'failed' || outcome === 'cancelled') && payment && available && (
              <Button variant="primary" size="lg" isFullWidth disabled={isPaying} onClick={tryAgain}>
                {t('booking:online.payAgain')}
              </Button>
            )}
            <Link href={payment?.order_id ? `/${locale}/shop` : `/${locale}/bookings`}>
              <Button variant={outcome === 'paid' ? 'primary' : 'ghost'} size="lg" isFullWidth>
                {t(payment?.order_id ? 'booking:online.toShop' : 'booking:online.toBookings')}
              </Button>
            </Link>
          </div>
        </Card>
      </LoadGate>
    </main>
  );
}

export default function CheckoutCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-[75vh]" />}>
      <PaymentResultContent />
    </Suspense>
  );
}
