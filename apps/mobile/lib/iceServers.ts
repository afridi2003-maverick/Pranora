import type { TypedSupabaseClient } from '@pranora/api';
import { apiBaseUrl } from './auth-api';

/** Servers that help two devices reach each other. Without them only people on one network connect. */
export async function fetchIceServers(client: TypedSupabaseClient): Promise<RTCIceServer[]> {
  const { data } = await client.auth.getSession();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const response = await fetch(`${apiBaseUrl()}/api/calls/ice`, {
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      signal: stop.signal,
    });
    if (!response.ok) return [];
    const { iceServers } = (await response.json()) as { iceServers?: RTCIceServer[] };
    return iceServers ?? [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
