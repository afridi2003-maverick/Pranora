'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { useSession } from './useSession';

export type OnlineMethod = 'bkash' | 'nagad' | 'rocket' | 'card';

/** The one thing being paid for. */
export type PayTarget = { bookingId: string } | { orderId: string } | { consultationId: string };

/** Whether online payment can be offered, and how to start one. */
export function useOnlinePayment() {
  const { isLive, authFetch } = useSession();
  const { locale } = useLocale();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!isLive) return;
    let active = true;
    fetch('/api/payments/session')
      .then((res) => res.json())
      .then((body: { available?: boolean }) => active && setAvailable(body.available === true))
      .catch((err) => console.error('Could not check online payment', err));
    return () => {
      active = false;
    };
  }, [isLive]);

  /** Opens the gateway page. Throws when the payment could not be started. */
  const pay = useCallback(
    async (target: PayTarget, method: OnlineMethod) => {
      const res = await authFetch('/api/payments/session', {
        method: 'POST',
        body: JSON.stringify({ ...target, method, locale }),
      });
      const body = (await res.json().catch(() => ({}))) as { gatewayUrl?: string; error?: string };
      if (!res.ok || !body.gatewayUrl) throw new Error(body.error || 'Payment could not be started');
      window.location.assign(body.gatewayUrl);
    },
    [authFetch, locale]
  );

  return { available: isLive && available, pay };
}
