import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { emailSchema } from '@pranora/validation';
import { getClientIp, isUuid, readJsonObject, requireAuth } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { buildVerificationEmail } from '../../../../lib/verificationEmail';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from '../../../../lib/smtp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PURPOSES = ['account_email', 'provider_email', 'shelter_email'] as const;

const fail = (code: string, status: number) =>
  NextResponse.json({ success: false, code }, { status });

/**
 * Sends a verification code to the signed-in user. The code, its attempts and the waiting time
 * between emails are kept in the database, and the code is checked by `confirm_email_verification`.
 */
export async function POST(req: NextRequest) {
  const smtp = readSmtpConfigFromEnv();
  if (!smtp) return fail('not_configured', 503);

  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(req);
  const email = emailSchema.safeParse(
    typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  );
  const purpose = PURPOSES.find((p) => p === (body?.purpose ?? 'account_email'));
  const providerId = body?.providerId ?? null;
  if (!email.success || !purpose || (providerId !== null && !isUuid(providerId))) {
    return fail('invalid_request', 400);
  }

  const waits = await Promise.all([
    takeRequestSlot('email-ip', getClientIp(req) ?? 'unknown', 20, 3600),
    takeRequestSlot('email-to', email.data, 5, 3600),
  ]);
  if (Math.max(...waits) > 0) return fail('rate_limited', 429);

  const code = String(crypto.randomInt(100000, 1000000));
  const token = crypto.randomBytes(32).toString('hex');
  const { data, error } = await auth.supabaseAdmin.rpc('create_email_verification_challenge', {
    p_user_id: auth.user.id,
    p_email: email.data,
    p_purpose: purpose,
    p_provider_id: providerId,
    p_code: code,
    p_token: token,
  });
  if (error) {
    if (/wait before|too many/i.test(error.message)) return fail('rate_limited', 429);
    if (/already associated/i.test(error.message)) return fail('email_unavailable', 409);
    if (/not authorized|not found/i.test(error.message)) return fail('forbidden', 403);
    console.error('[email] could not create a verification code', error.message);
    return fail('send_failed', 500);
  }

  const locale = body?.locale === 'en' ? 'en' : 'bn';
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(req.url).origin;
  const content = buildVerificationEmail({
    locale,
    email: email.data,
    code,
    verifyUrl: `${baseUrl}/${locale}/verify-email?token=${token}`,
  });

  try {
    await sendMailViaSmtp(smtp, { to: email.data, ...content });
  } catch (err) {
    console.error('[email] sending failed', err instanceof Error ? err.message : err);
    return fail('send_failed', 502);
  }

  return NextResponse.json({
    success: true,
    verificationId: data?.verification_id,
    email: email.data,
    purpose,
    expiresAt: data?.expires_at,
  });
}
