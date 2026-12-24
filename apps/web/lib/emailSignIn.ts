import type { TypedSupabaseClient } from '@pranora/api';
import { emailSchema } from '@pranora/validation';
import { authLimitMessage } from './authErrors';

/** Signs in with an email. Null when it worked, otherwise a code for authErrorMessage or a message. */
export async function signInWithEmail(
  supabase: TypedSupabaseClient,
  t: (key: string) => string,
  email: string,
  password: string
): Promise<{ code?: string; message?: string } | null> {
  const address = email.trim().toLowerCase();
  if (!emailSchema.safeParse(address).success || !password) return { code: 'invalid_credentials' };
  const message = await authLimitMessage(t, address);
  if (message) return { message };
  const { error } = await supabase.auth.signInWithPassword({ email: address, password });
  return error ? { code: error.code ?? 'invalid_credentials' } : null;
}
