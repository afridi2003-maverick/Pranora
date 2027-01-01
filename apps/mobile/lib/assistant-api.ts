import type { AssistantAnswer, TypedSupabaseClient } from '@pranora/api';
import type { AssistantRequest } from '@pranora/validation';
import { apiBaseUrl } from './auth-api';

/** Asks the AI on the web server, with the same rules and limits as the website. Null when it cannot answer. */
export async function askOnlineAi(
  client: TypedSupabaseClient,
  request: Pick<AssistantRequest, 'text' | 'locale' | 'history' | 'pet'> &
    Partial<Pick<AssistantRequest, 'photo' | 'photoIsNew'>>
): Promise<AssistantAnswer | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 60_000);
  try {
    const { data } = await client.auth.getSession();
    if (!data.session) return null;
    const response = await fetch(`${apiBaseUrl()}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify(request),
      signal: stop.signal,
    });
    return response.ok ? ((await response.json()) as AssistantAnswer) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type SpokenAnswer = { text: string } | { problem: 'limit' | 'failed' };

/** Has the web server write down a recording. Nothing is stored there. */
export async function writeDown(
  client: TypedSupabaseClient,
  sound: string,
  locale: 'bn' | 'en'
): Promise<SpokenAnswer> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 50_000);
  try {
    const { data } = await client.auth.getSession();
    const response = await fetch(`${apiBaseUrl()}/api/assistant/listen`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ sound, locale }),
      signal: stop.signal,
    });
    if (response.status === 429) return { problem: 'limit' };
    const text = response.ok ? ((await response.json()) as { text?: string }).text : '';
    return text ? { text } : { problem: 'failed' };
  } catch {
    return { problem: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}
