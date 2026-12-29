import type { TypedSupabaseClient } from '@pranora/api';
import { apiBaseUrl } from './auth-api';

/** The website refused the request. `code` is what it said, when it said anything. */
export class WebApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null
  ) {
    super(code ?? `The website answered ${status}`);
  }
}

interface WebApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

/**
 * Calls the website's own server as the signed-in person, so the app and the website follow the
 * same rules and change the same data. The server checks the person's rights on every call.
 */
export async function webApi<T>(
  client: TypedSupabaseClient,
  path: string,
  { method = 'GET', body }: WebApiOptions = {}
): Promise<T> {
  const { data } = await client.auth.getSession();
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${data.session?.access_token ?? ''}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok) {
    throw new WebApiError(response.status, answer?.code ?? answer?.error ?? null);
  }
  return answer as T;
}

/** The part after the question mark. React Native's own URLSearchParams is not complete. */
export function toQuery(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
}
