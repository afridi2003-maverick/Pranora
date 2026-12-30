'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { OnlineMethod } from '@pranora/validation';
import { useSession } from './useSession';

export type { OnlineMethod };

/** The one thing being paid for. */
export type PayTarget =
  | { bookingId: string }
  | { orderId: string }
  | { consultationId: string }
  /** Only the advance of a shop order. Without an account the reference made at checkout is needed. */
  | { orderId: string; advance: true; clientRef?: string };

const GUEST_ORDER_KEY = 'pranora-guest-order';

/**
 * Keeps the latest order without an account, so its buyer can try again after cancelling at the
 * gateway. Not in sessionStorage, which useSession empties for everyone who is signed out. The
 * reference can only be used to pay for the order.
 */
export function rememberGuestOrder(orderId: string, clientRef: string) {
  try {
    localStorage.setItem(GUEST_ORDER_KEY, JSON.stringify({ orderId, clientRef }));
  } catch {
    // Storage can be off; paying again is then not offered
  }
}

/** The reference of the latest order without an account, when it is this one. */
export function guestOrderRef(orderId: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_ORDER_KEY) ?? 'null');
    return saved?.orderId === orderId ? saved.clientRef : null;
  } catch {
    return null;
  }
}

/** Whether online payment can be offered, and how to start one. */
export function useOnlinePayment() {
  const { isLive, authFetch } = useSession();
  const { locale } = useLocale();
  const [available, setAvailable] = useState<boolean | null>(null);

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

  return {
    available: isLive && available === true,
    /** The server has no gateway account. Not known yet counts as false. */
    isOff: isLive && available === false,
    pay,
  };
}
