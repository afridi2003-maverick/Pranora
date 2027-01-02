import type { PetContextInfo, TypedSupabaseClient } from '@pranora/api';
import { apiBaseUrl } from './auth-api';

export interface CallDetails {
  locale: 'bn' | 'en';
  /** Only when the owner shares it. */
  pet: PetContextInfo | null;
}

export type CallAnswer = { answer: string } | { problem: 'limit' | 'off' | 'failed' };

/** The person's number in the line, or 0 when it is their turn. Null when the server did not answer. */
export type LineAnswer = { place: number | null } | { problem: 'limit' | 'off' };

/** Whether pet owners may call the AI, ask by speaking and have their chats saved now. The server decides again each time. */
export async function readAiSwitches(): Promise<{
  canCall: boolean;
  canListen: boolean;
  canSave: boolean;
}> {
  try {
    const response = await fetch(`${apiBaseUrl()}/api/assistant`);
    const body = (response.ok ? await response.json() : {}) as Record<string, unknown>;
    return {
      canCall: body.canCall === true,
      canListen: body.canListen === true,
      canSave: body.canSave === true,
    };
  } catch {
    return { canCall: false, canListen: false, canSave: false };
  }
}

async function askLine(client: TypedSupabaseClient, method: 'POST' | 'DELETE'): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const { data } = await client.auth.getSession();
    return await fetch(`${apiBaseUrl()}/api/assistant/call/line`, {
      method,
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      signal: stop.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Joins the line for a call, or keeps the place in it. */
export async function askForTurn(client: TypedSupabaseClient): Promise<LineAnswer> {
  try {
    const response = await askLine(client, 'POST');
    if (response.status === 429) return { problem: 'limit' };
    if (response.status === 503) return { problem: 'off' };
    return { place: response.ok ? ((await response.json()) as { place: number }).place : null };
  } catch {
    return { place: null };
  }
}

/** Lets the next person in. Without it the place is lost after its time. */
export async function leaveLine(client: TypedSupabaseClient): Promise<void> {
  await askLine(client, 'DELETE').catch(() => undefined);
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
