import type { PhoneMessage } from './message.ts';

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo takes at most this many messages in one request. */
export const EXPO_BATCH = 100;

export type PhoneResult = 'sent' | 'gone' | 'failed';

export const isPhone = (endpoint: string) => /^Expo(nent)?PushToken\[/.test(endpoint);

/** What happened to each message, in the same order. Throws when Expo refused the whole request. */
export async function sendToPhones(
  messages: PhoneMessage[],
  accessToken: string | undefined,
  timeoutMs: number,
  request: typeof fetch = fetch
): Promise<PhoneResult[]> {
  const response = await request(EXPO_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Expo ${response.status}`);

  const { data } = (await response.json()) as {
    data?: Array<{ status: string; details?: { error?: string } }>;
  };
  return messages.map((_, i) => {
    const ticket = data?.[i];
    if (ticket?.status === 'ok') return 'sent';
    return ticket?.details?.error === 'DeviceNotRegistered' ? 'gone' : 'failed';
  });
}
