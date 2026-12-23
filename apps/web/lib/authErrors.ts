type Translate = (key: string, params?: Record<string, string | number>) => string;

const KEYS: Record<string, string> = {
  invalid_credentials: 'badLogin',
  email_not_confirmed: 'emailNotConfirmed',
  user_banned: 'blocked',
  otp_expired: 'codeWrong',
  code_wrong: 'codeWrong',
  code_invalid: 'codeWrong',
  expired: 'expired',
  link_invalid: 'expired',
  already_verified: 'alreadyVerified',
  too_many_attempts: 'tooManyAttempts',
  email_unavailable: 'emailUnavailable',
  email_exists: 'emailUnavailable',
  weak_password: 'weakPassword',
  same_password: 'samePassword',
  session_not_found: 'expired',
  not_signed_in: 'signInFirst',
  over_request_rate_limit: 'rateLimited',
  over_sms_send_rate_limit: 'rateLimited',
  over_email_send_rate_limit: 'rateLimited',
  rate_limited: 'rateLimited',
  send_failed: 'sendFailed',
  sms_send_failed: 'sendFailed',
};

/** A message people can act on. The service's own wording is never shown. */
export function authErrorMessage(t: Translate, code?: string | null): string {
  return t(`auth:errors.${(code && KEYS[code]) || 'failed'}`);
}

/** Null when the attempt may go ahead, otherwise the message to show. */
export async function authLimitMessage(t: Translate, identifier: string): Promise<string | null> {
  const res = await fetch('/api/auth/rate-limit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier }),
  });
  return res.status === 429 ? t('auth:errors.rateLimited') : null;
}
