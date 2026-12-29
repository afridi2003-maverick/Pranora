import type { TypedSupabaseClient } from '@pranora/api';
import { apiBaseUrl } from './auth-api';

/** The names of the messages under auth:errors. */
type SignInProblem = 'badLogin' | 'emailNotConfirmed' | 'blocked' | 'rateLimited' | 'failed';

const PROBLEMS: Record<string, SignInProblem> = {
  invalid_credentials: 'badLogin',
  email_not_confirmed: 'emailNotConfirmed',
  user_banned: 'blocked',
  over_request_rate_limit: 'rateLimited',
};

/** Signs in with an email, for accounts without a mobile number. Null when it worked. */
export async function emailSignInProblem(
  client: TypedSupabaseClient,
  email: string,
  password: string
): Promise<SignInProblem | null> {
  // The same count of attempts as on the website
  const limit = await fetch(`${apiBaseUrl()}/api/auth/rate-limit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email }),
  });
  if (limit.status === 429) return 'rateLimited';
  const { error } = await client.auth.signInWithPassword({ email, password });
  return error ? (PROBLEMS[error.code ?? 'invalid_credentials'] ?? 'failed') : null;
}
