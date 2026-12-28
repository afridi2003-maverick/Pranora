import { Linking } from 'react-native';
import type { TypedSupabaseClient } from '@pranora/api';
import type { OnlineMethod } from '@pranora/validation';
import { apiBaseUrl } from './auth-api';

interface AdvanceTarget {
  orderId: string;
  /** Proves a guest's order is theirs. */
  clientRef?: string;
}

/** False when the server has no gateway account, so no order can be confirmed. */
export async function isOnlinePaymentOn(): Promise<boolean> {
  const response = await fetch(`${apiBaseUrl()}/api/payments/session`);
  return ((await response.json()) as { available?: boolean }).available === true;
}

/** Opens the gateway in the browser. The web server confirms the payment, not the app. */
export async function openAdvancePayment(
  client: TypedSupabaseClient,
  target: AdvanceTarget,
  method: OnlineMethod,
  locale: string
): Promise<void> {
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  const response = await fetch(`${apiBaseUrl()}/api/payments/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ ...target, advance: true, method, locale }),
  });
  const body = (await response.json().catch(() => ({}))) as { gatewayUrl?: string };
  if (!response.ok || !body.gatewayUrl) throw new Error(`Payment could not be started (${response.status})`);
  await Linking.openURL(body.gatewayUrl);
}
