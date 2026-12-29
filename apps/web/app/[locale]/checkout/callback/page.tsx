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
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, CheckCircle2, Hourglass, Pause, AlertTriangle } from '@pranora/ui';
import { LoadGate } from '../../../../components/LoadGate';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { guestOrderRef, useOnlinePayment, type OnlineMethod } from '../../../../hooks/useOnlinePayment';

interface PaymentResult {
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  amount: number;
  method: OnlineMethod;
  booking_id: string | null;
  order_id: string | null;
  consultation_id?: string | null;
  purpose?: 'full' | 'advance';
  refund_status?: string;
  /** Only when nobody is signed in here. */
  orders?: { code: string } | null;
}

const ICONS = { paid: <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, pending: <Hourglass className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, cancelled: <Pause className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />, failed: <AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> } as const;

function PaymentResultContent() {
  const { t, locale } = useLocale();
  const params = useSearchParams();
  const tranId = params.get('tran_id') ?? '';
  const { available, pay } = useOnlinePayment();
  const [error, setError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  const { user } = useSession();
  const [payment, , state] = useLiveData<PaymentResult | null>(
    async (client) => {
      if (!user) {
        const res = await fetch(`/api/payments/result?tran_id=${encodeURIComponent(tranId)}`);
        if (!res.ok) throw new Error(`The payment could not be read (${res.status})`);
        return ((await res.json()) as { payment: PaymentResult | null }).payment;
      }
      const { data, error: loadError } = await client
        .from('payments' as never)
        .select('*')
        .eq('gateway_tran_id', tranId)
        .maybeSingle();
      if (loadError) throw loadError;
      return data as PaymentResult | null;
    },
    { empty: null, sample: null, deps: [tranId], requireAuth: false }
  );

  const outcome: keyof typeof ICONS =
    payment?.status === 'paid'
      ? 'paid'
      : payment?.status === 'pending' && params.get('result') === 'success'
        ? 'pending'
        : params.get('result') === 'cancelled'
          ? 'cancelled'
          : 'failed';

  // For example, the vet accepted before the money arrived
  const isReturned =
    outcome === 'paid' && Boolean(payment?.consultation_id) && payment?.refund_status === 'requested';

  const [backTo, backLabel] = payment?.order_id
    ? ['shop', 'toShop']
    : payment?.consultation_id
      ? ['online-consult', 'toConsults']
      : ['bookings', 'toBookings'];

  const clientRef = !user && payment?.order_id ? guestOrderRef(payment.order_id) : null;
  const canRetry = Boolean(user || clientRef);

  const tryAgain = async () => {
    if (!payment) return;
    setError(null);
    setIsPaying(true);
    try {
      await pay(
        payment.booking_id
          ? { bookingId: payment.booking_id }
          : payment.consultation_id
            ? { consultationId: payment.consultation_id }
            : payment.purpose === 'advance'
              ? { orderId: payment.order_id!, advance: true, ...(clientRef && { clientRef }) }
              : { orderId: payment.order_id! },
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
                  {t(`booking:online.${isReturned ? 'returned' : outcome}Title`)}
                </h1>
                <p className="text-sm text-content-secondary mt-1">
                  {t(`booking:online.${isReturned ? 'returned' : outcome}Text`)}
                </p>
                {outcome === 'paid' && payment.orders && (
                  <p className="mt-2 text-base font-semibold text-content-primary">
                    {t('services:shop.advance.confirmed', { code: payment.orders.code })}
                  </p>
                )}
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
                  <dd className="font-bold text-content-primary">৳{formatNumber(payment.amount, locale)}</dd>
                </div>
              </dl>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2">
            {outcome === 'pending' && payment && (
              <Button variant="primary" size="lg" isFullWidth onClick={state.reload}>
                {t('booking:online.checkAgain')}
              </Button>
            )}
            {(outcome === 'failed' || outcome === 'cancelled') && payment && available && canRetry && (
              <Button variant="primary" size="lg" isFullWidth disabled={isPaying} onClick={tryAgain}>
                {t('booking:online.payAgain')}
              </Button>
            )}
            <Link href={`/${locale}/${backTo}`}>
              <Button variant={outcome === 'paid' ? 'primary' : 'ghost'} size="lg" isFullWidth>
                {t(`booking:online.${backLabel}`)}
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
