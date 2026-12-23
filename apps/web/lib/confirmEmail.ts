import type { TypedSupabaseClient } from '@pranora/api';

/** Sends the link that confirms a new account. Returns an error code, or null when it was sent. */
export async function sendConfirmationEmail(
  client: TypedSupabaseClient,
  email: string,
  locale: string
): Promise<string | null> {
  const { error } = await client.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${window.location.origin}/${locale}/auth/callback` },
  });
  return error ? error.code ?? 'send_failed' : null;
}
