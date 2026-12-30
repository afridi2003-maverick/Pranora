import { useCallback, useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { webApi } from '../lib/web-api';
import { useLiveData } from './useLiveData';
import { useSession } from './useSession';

/**
 * Pays for a booking on the payment gateway's own page, opened in the browser. The website's
 * server starts it, takes the amount from the database and confirms the result.
 */
export function useOnlinePayment(onReturn: () => void) {
  const { supabase } = useSession();
  const { locale } = useLocale();
  const [{ available }] = useLiveData<{ available?: boolean }>(
    (client) => webApi(client, '/api/payments/session'),
    { empty: {}, sample: {} }
  );

  const isPaying = useRef(false);
  const latest = useRef(onReturn);
  latest.current = onReturn;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || !isPaying.current) return;
      isPaying.current = false;
      latest.current();
    });
    return () => listener.remove();
  }, []);

  /** Throws when the payment could not be started. */
  const pay = useCallback(
    async (bookingId: string) => {
      if (!supabase) throw new Error('No server to pay through');
      const { gatewayUrl } = await webApi<{ gatewayUrl?: string }>(
        supabase,
        '/api/payments/session',
        {
          method: 'POST',
          body: { bookingId, method: 'card', locale },
        }
      );
      if (!gatewayUrl) throw new Error('Payment could not be started');
      isPaying.current = true;
      await Linking.openURL(gatewayUrl);
    },
    [supabase, locale]
  );

  return { available: available === true, pay };
}
