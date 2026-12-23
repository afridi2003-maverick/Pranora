import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { emailSchema } from '@pranora/validation';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from '../../../../lib/smtp';

export const runtime = 'nodejs';

const CHALLENGE_COOKIE = 'pranora_email_verif';
const VERIFIED_COOKIE = 'pranora_email_verified';
const CHALLENGE_TTL_MS = 10 * 60_000;
const COOLDOWN_MS = 60_000;
const MAX_ATTEMPTS = 5;

interface SignedChallengePayload {
  id: string;
  email: string;
  codeHash: string;
  tokenHash: string;
  attempts: number;
  maxAttempts: number;
  iatMs: number;
  expMs: number;
}

interface SignedVerifiedPayload {
  email: string;
  verifiedAt: string;
}

function getSigningSecret(): string {
  // FIND-29: use a dedicated secret only. Falling back to SMTP_PASS or the
  // service-role key coupled unrelated secrets, so leaking one broke the other.
  const secret = process.env.EMAIL_VERIFICATION_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV !== 'production') {
    return 'pranora-local-dev-email-secret';
  }
  throw new Error('EMAIL_VERIFICATION_SECRET must be set in production');
}

// FIND-28: key the challenge hashes with the server secret. The cookie carries
// id + email in cleartext, so a plain sha256(id:email:code) let the 6-digit code
// be brute-forced offline from a stolen cookie (~10^6 hashes). A keyed HMAC can
// only be computed with the server-side secret, which is never sent to the client.
function keyedHash(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value, 'utf8').digest('hex');
}

function signPayload(payload: object, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(cookieValue: string | undefined, secret: string): T | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 2) return null;
  const encoded = parts[0];
  const sig = parts[1];
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildVerificationEmailContent(params: {
  locale: 'bn' | 'en';
  email: string;
  code: string;
  verifyUrl: string;
}) {
  const isBangla = params.locale === 'bn';
  const subject = isBangla
    ? `প্রাণোরা — আপনার ইমেইল যাচাই করুন (${params.code})`
    : `Pranora — Verify your email (${params.code})`;

  const safeEmail = escapeHtml(params.email);
  const safeCode = escapeHtml(params.code);
  const safeUrl = escapeHtml(params.verifyUrl);

  const html = isBangla
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">প্রাণোরা (Pranora)</h2>
        <p><strong>${safeEmail}</strong> যাচাই করতে নিচের ৬ সংখ্যার কোডটি লিখুন অথবা বাটনে ক্লিক করুন:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">ইমেইল যাচাই করুন</a>
        </p>
        <p style="font-size: 12px; color: #526056;">কোড ও লিংকটি ১০ মিনিটের মধ্যে মেয়াদোত্তীর্ণ হবে।</p>
      </div>
    `.trim()
    : `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">Pranora</h2>
        <p>To verify <strong>${safeEmail}</strong>, enter the 6-digit code below or click the confirmation button:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">Verify Email Address</a>
        </p>
        <p style="font-size: 12px; color: #526056;">This code and link expire in 10 minutes.</p>
      </div>
    `.trim();

  const text = isBangla
    ? `প্রাণোরা ইমেইল যাচাইকরণ কোড: ${params.code}\nলিংক: ${params.verifyUrl}\nমেয়াদ: ১০ মিনিট`
    : `Pranora email verification code: ${params.code}\nVerification link: ${params.verifyUrl}\nExpires in 10 minutes.`;

  return { subject, html, text };
}

export async function GET() {
  const smtp = readSmtpConfigFromEnv();
  const secret = getSigningSecret();
  const cookieStore = cookies();

  const verified = verifySignedPayload<SignedVerifiedPayload>(
    cookieStore.get(VERIFIED_COOKIE)?.value,
    secret
  );
  const challenge = verifySignedPayload<SignedChallengePayload>(
    cookieStore.get(CHALLENGE_COOKIE)?.value,
    secret
  );
  const nowMs = Date.now();
  const pending =
    challenge && challenge.expMs > nowMs
      ? {
          id: challenge.id,
          email: challenge.email,
          purpose: 'account_email' as const,
          expiresAt: new Date(challenge.expMs).toISOString(),
          createdAt: new Date(challenge.iatMs).toISOString(),
          attemptsRemaining: Math.max(0, challenge.maxAttempts - challenge.attempts),
        }
      : null;

  return NextResponse.json({
    configured: Boolean(smtp),
    senderEmail: smtp?.user || null,
    status: {
      email: verified?.email ?? null,
      emailVerified: Boolean(verified?.email),
      emailVerifiedAt: verified?.verifiedAt ?? null,
      pending,
    },
  });
}

export async function POST(req: Request) {
  const smtp = readSmtpConfigFromEnv();
  if (!smtp) {
    return NextResponse.json(
      {
        configured: false,
        error: 'SMTP_USER and SMTP_PASS are not configured on the server.',
      },
      { status: 503 }
    );
  }

  const secret = getSigningSecret();
  const cookieStore = cookies();
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'request' | 'confirm';
    email?: string;
    code?: string;
    token?: string;
    locale?: 'bn' | 'en';
  };

  if (body.action === 'request') {
    const parsed = emailSchema.safeParse((body.email || '').trim().toLowerCase());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const nowMs = Date.now();
    const existing = verifySignedPayload<SignedChallengePayload>(
      cookieStore.get(CHALLENGE_COOKIE)?.value,
      secret
    );
    if (existing && nowMs - existing.iatMs < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - (nowMs - existing.iatMs)) / 1000);
      return NextResponse.json(
        { error: `Please wait ${waitSec}s before requesting another verification email.` },
        { status: 429 }
      );
    }

    const id = crypto.randomUUID();
    const code = String(crypto.randomInt(100000, 1000000));
    const token = crypto.randomBytes(32).toString('hex');
    const locale = body.locale === 'en' ? 'en' : 'bn';
    const requestOrigin = new URL(req.url).origin;
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || requestOrigin;
    const verifyUrl = `${baseUrl}/${locale}/verify-email?token=${encodeURIComponent(token)}`;

    const content = buildVerificationEmailContent({
      locale,
      email: parsed.data,
      code,
      verifyUrl,
    });

    try {
      await sendMailViaSmtp(smtp, {
        to: parsed.data,
        subject: content.subject,
        text: content.text,
        html: content.html,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Unable to send email via Gmail SMTP.',
        },
        { status: 502 }
      );
    }

    const challenge: SignedChallengePayload = {
      id,
      email: parsed.data,
      codeHash: keyedHash(`${id}:${parsed.data}:${code}`, secret),
      tokenHash: keyedHash(`token:${token}`, secret),
      attempts: 0,
      maxAttempts: MAX_ATTEMPTS,
      iatMs: nowMs,
      expMs: nowMs + CHALLENGE_TTL_MS,
    };

    const res = NextResponse.json({
      success: true,
      verificationId: id,
      email: parsed.data,
      purpose: 'account_email',
      expiresAt: new Date(challenge.expMs).toISOString(),
      delivery: 'gmail_smtp',
    });

    res.cookies.set(CHALLENGE_COOKIE, signPayload(challenge, secret), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: Math.floor(CHALLENGE_TTL_MS / 1000),
    });
    return res;
  }

  if (body.action === 'confirm') {
    const challenge = verifySignedPayload<SignedChallengePayload>(
      cookieStore.get(CHALLENGE_COOKIE)?.value,
      secret
    );
    if (!challenge) {
      return NextResponse.json(
        { error: 'No active verification challenge found. Request a new code.' },
        { status: 400 }
      );
    }

    if (challenge.expMs <= Date.now()) {
      const expiredRes = NextResponse.json(
        { error: 'Verification code or link has expired. Request a new one.' },
        { status: 400 }
      );
      expiredRes.cookies.delete(CHALLENGE_COOKIE);
      return expiredRes;
    }

    const token = body.token?.trim();
    const email = body.email?.trim().toLowerCase();
    const code = body.code?.trim();

    if (token) {
      if (keyedHash(`token:${token}`, secret) !== challenge.tokenHash) {
        return NextResponse.json(
          { error: 'Invalid verification link.' },
          { status: 400 }
        );
      }
    } else {
      if (!email || email !== challenge.email || !code || !/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { error: 'Enter the verified email and 6-digit code.' },
          { status: 400 }
        );
      }
      if (challenge.attempts >= challenge.maxAttempts) {
        return NextResponse.json(
          { error: 'Maximum attempts exceeded. Please request a new code.' },
          { status: 429 }
        );
      }
      const codeHash = keyedHash(`${challenge.id}:${challenge.email}:${code}`, secret);
      if (codeHash !== challenge.codeHash) {
        const nextAttempts = challenge.attempts + 1;
        const left = Math.max(0, challenge.maxAttempts - nextAttempts);
        const failRes = NextResponse.json(
          { error: `Invalid verification code (${left} attempts remaining)` },
          { status: 400 }
        );
        if (left === 0) {
          failRes.cookies.delete(CHALLENGE_COOKIE);
        } else {
          failRes.cookies.set(
            CHALLENGE_COOKIE,
            signPayload({ ...challenge, attempts: nextAttempts }, secret),
            {
              httpOnly: true,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
              path: '/',
              maxAge: Math.max(1, Math.floor((challenge.expMs - Date.now()) / 1000)),
            }
          );
        }
        return failRes;
      }
    }

    const verifiedAt = new Date().toISOString();
    const successRes = NextResponse.json({
      success: true,
      verificationId: challenge.id,
      email: challenge.email,
      purpose: 'account_email',
      verifiedAt,
    });
    successRes.cookies.delete(CHALLENGE_COOKIE);
    successRes.cookies.set(
      VERIFIED_COOKIE,
      signPayload({ email: challenge.email, verifiedAt }, secret),
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 30 * 24 * 60 * 60,
      }
    );
    return successRes;
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
