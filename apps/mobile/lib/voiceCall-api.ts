import type { PetContextInfo, TypedSupabaseClient } from '@pranora/api';
import { apiBaseUrl } from './auth-api';

export interface CallDetails {
  locale: 'bn' | 'en';
  /** Only when the owner shares it. */
  pet: PetContextInfo | null;
}

export type CallAnswer = { answer: string } | { problem: 'limit' | 'off' | 'failed' };

/** Whether pet owners may talk to the AI now. The server decides again when a call starts. */
export async function isVoiceCallOn(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl()}/api/assistant`);
    return response.ok && ((await response.json()) as { canCall?: boolean }).canCall === true;
  } catch {
    return false;
  }
}

/** Sends this phone's side of the call to the web server, which connects it to Google. The key never comes here. */
export async function requestVoiceCall(
  client: TypedSupabaseClient,
  offer: string,
  { locale, pet }: CallDetails
): Promise<CallAnswer> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 50_000);
  try {
    const { data } = await client.auth.getSession();
    const response = await fetch(`${apiBaseUrl()}/api/assistant/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({
        offer,
        locale,
        pet: pet?.species ? { species: pet.species, ageMonths: pet.age_months ?? null } : null,
      }),
      signal: stop.signal,
    });
    if (response.status === 429) return { problem: 'limit' };
    if (response.status === 503) return { problem: 'off' };
    const body = (await response.json()) as { answer?: string };
    return response.ok && body.answer ? { answer: body.answer } : { problem: 'failed' };
  } catch {
    return { problem: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}
