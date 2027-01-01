import type { AuthApiCode } from '@pranora/api';
import { serviceSupabase, supabaseErrorCode } from './auth-server';
import { buildResetEmail, buildSignupCodeEmail } from './authEmailText';
import { takeRequestSlot } from './rateLimit';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from './smtp';

type Lang = 'bn' | 'en';
type ServiceClient = NonNullable<ReturnType<typeof serviceSupabase>>;

/** The service key and the mailbox are both needed: Supabase makes the codes and links, we send them. */
function mailer() {
  const smtp = readSmtpConfigFromEnv();
  const admin = serviceSupabase();
  if (smtp && admin) return { smtp, admin };
  console.error('[auth] Set SMTP_USER, SMTP_PASS and SUPABASE_SERVICE_ROLE_KEY to send sign up and reset emails');
  return null;
}

/** One email a minute and five an hour per address, so nobody can flood an inbox. */
async function emailWait(scope: string, email: string): Promise<number> {
  const minute = await takeRequestSlot(`${scope}-minute`, email, 1, 60);
  return minute > 0 ? minute : takeRequestSlot(`${scope}-hour`, email, 5, 3600);
}

/** Creates the unverified account if needed and emails its code. */
export async function sendSignupCode(
  input: { email: string; password: string; fullName?: string; accountType?: string },
  lang: Lang
): Promise<{ code?: AuthApiCode; retryAfter?: number }> {
  const mail = mailer();
  if (!mail) return { code: 'NOT_CONFIGURED' };
  const wait = await emailWait('signup-code', input.email);
  if (wait > 0) return { code: wait > 60 ? 'TOO_MANY_ATTEMPTS' : 'OTP_TOO_SOON', retryAfter: wait };

  // The phone is left out: a unique phone on an unverified account would block its real owner
  const { data, error } = await mail.admin.auth.admin.generateLink({
    type: 'signup',
    email: input.email,
    password: input.password,
    options: {
      data: {
        ...(input.fullName && { full_name: input.fullName }),
        // The database makes a pet owner only of someone who chose to be one. It gives no other role.
        ...(input.accountType && { account_type: input.accountType }),
        locale: lang,
      },
    },
  });
  if (error) {
    const code = supabaseErrorCode(error);
    if (code !== 'DUPLICATE_ACCOUNT') console.error('[auth] sign up code', error.code, error.message);
    return { code };
  }
  try {
    await sendMailViaSmtp(mail.smtp, { to: input.email, ...buildSignupCodeEmail(lang, data.properties.email_otp) });
    return {};
  } catch (err) {
    console.error('[auth] sign up email', err instanceof Error ? err.message : err);
    return { code: 'NOT_CONFIGURED' };
  }
}

/** The email an account signs in with, found by its phone. */
export async function findAuthEmail(
  admin: ServiceClient,
  phone: string
): Promise<{ found: boolean; email?: string }> {
  const { data: profile, error } = await admin.from('profiles').select('id').eq('phone', phone).maybeSingle();
  if (error) throw new Error(`profile lookup failed: ${error.code}`);
  if (!profile) return { found: false };
  const { data, error: userError } = await admin.auth.admin.getUserById(profile.id);
  // Without this a failing lookup would be answered like a wrong password
  if (userError && userError.code !== 'user_not_found') throw new Error(`account lookup failed: ${userError.code}`);
  return { found: Boolean(data.user), email: data.user?.email || undefined };
}

export const canSendAuthEmail = () => mailer() !== null;

/** Emails a password link together with the login phone number. Silent when there is no such account. */
export async function sendResetEmail(identifier: { email?: string; phone?: string }, lang: Lang, baseUrl: string) {
  const mail = mailer();
  if (!mail) return;
  const email = identifier.email ?? (identifier.phone && (await findAuthEmail(mail.admin, identifier.phone)).email);
  if (!email || (await emailWait('reset', email)) > 0) return;

  const { data, error } = await mail.admin.auth.admin.generateLink({ type: 'recovery', email });
  if (error) {
    if (error.code !== 'user_not_found') console.error('[auth] reset link', error.code, error.message);
    return;
  }
  const { data: profile } = await mail.admin.from('profiles').select('phone').eq('id', data.user.id).maybeSingle();
  const url = `${baseUrl}/${lang}/auth/callback?type=recovery&token_hash=${encodeURIComponent(data.properties.hashed_token)}`;
  await sendMailViaSmtp(mail.smtp, { to: email, ...buildResetEmail(lang, url, profile?.phone) });
}

/** Frees a phone held by an account that was never verified. */
export async function releaseUnverifiedPhone(admin: ServiceClient, phone: string, keepUserId: string) {
  const { data: holder } = await admin.from('profiles').select('id').eq('phone', phone).neq('id', keepUserId).maybeSingle();
  if (!holder) return;
  const { data } = await admin.auth.admin.getUserById(holder.id);
  if (!data.user || data.user.email_confirmed_at || data.user.phone_confirmed_at) return;
  await admin.from('profiles').update({ phone: null }).eq('id', holder.id);
}
