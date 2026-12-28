import { NextResponse } from 'next/server';
import type { GuestOrderCode } from '@pranora/api';
import { GuestOrderProofSchema } from '@pranora/validation';
import { getClientIp } from '../../../../../lib/adminAuth';
import { corsHeaders, preflight } from '../../../../../lib/auth-server';
import { buildOrderCodeEmail } from '../../../../../lib/authEmailText';
import { issueGuestCode } from '../../../../../lib/guestOrderCode';
import { takeRequestSlot } from '../../../../../lib/rateLimit';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from '../../../../../lib/smtp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const OPTIONS = preflight;

/** Emails the code that a shop order without an account needs. */
export async function POST(request: Request) {
  const headers = corsHeaders(request);
  const refuse = (code: GuestOrderCode, status: number) => NextResponse.json({ code }, { status, headers });

  const body = (await request.json().catch(() => null)) as { email?: unknown; locale?: unknown } | null;
  const email = GuestOrderProofSchema.shape.email.safeParse(body?.email);
  if (!email.success) return refuse('invalid', 400);

  const smtp = readSmtpConfigFromEnv();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!smtp || !secret) {
    console.error('[guest-order] Set SMTP_USER, SMTP_PASS and SUPABASE_SERVICE_ROLE_KEY to email order codes');
    return refuse('unavailable', 503);
  }

  // Nobody can flood an inbox, or use this to email many addresses
  const isTooSoon =
    (await takeRequestSlot('guest-code-address', getClientIp(request) ?? 'unknown', 20, 3600)) > 0 ||
    (await takeRequestSlot('guest-code-minute', email.data, 1, 60)) > 0 ||
    (await takeRequestSlot('guest-code-hour', email.data, 5, 3600)) > 0;
  if (isTooSoon) return refuse('code_too_soon', 429);

  const { code, token } = issueGuestCode(secret, email.data);
  try {
    await sendMailViaSmtp(smtp, {
      to: email.data,
      ...buildOrderCodeEmail(body?.locale === 'en' ? 'en' : 'bn', code),
    });
  } catch (err) {
    console.error('[guest-order] code email', err instanceof Error ? err.message : err);
    return refuse('unavailable', 502);
  }
  return NextResponse.json({ token }, { headers });
}
