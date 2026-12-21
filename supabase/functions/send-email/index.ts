// ============================================================
// Supabase Edge Function: send-email
// Generates verification OTP + link token, persists hashed challenge,
// and delivers localized (bn/en) verification emails via Resend API
// (with safe console fallback in local development).
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

type VerificationPurpose = 'account_email' | 'provider_email' | 'shelter_email';
type EmailLocale = 'bn' | 'en';

interface RequestVerificationPayload {
  action?: 'request_verification' | 'send_custom';
  email?: string;
  purpose?: VerificationPurpose;
  providerId?: string | null;
  locale?: EmailLocale;
  appBaseUrl?: string;
  // Server-only custom email fields
  subject?: string;
  html?: string;
  text?: string;
}

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function buildCorsHeaders(origin: string | null) {
  const allowOrigin =
    origin && (ALLOWED_ORIGINS.length === 0 ? false : ALLOWED_ORIGINS.includes(origin))
      ? origin
      : ALLOWED_ORIGINS[0] || 'http://localhost:3000';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

function generateSixDigitCode(): string {
  const limit = 4_294_000_000;
  const buf = new Uint32Array(1);
  let value = limit;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return String(value % 1_000_000).padStart(6, '0');
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildVerificationEmail(params: {
  locale: EmailLocale;
  email: string;
  code: string;
  verifyUrl: string;
  purpose: VerificationPurpose;
}): { subject: string; html: string; text: string } {
  const { locale, email, code, verifyUrl, purpose } = params;
  const isBangla = locale === 'bn';

  const purposeLabel = isBangla
    ? purpose === 'account_email'
      ? 'অ্যাকাউন্ট ইমেইল'
      : purpose === 'shelter_email'
      ? 'শেল্টার ইমেইল'
      : 'প্রোভাইডার ইমেইল'
    : purpose === 'account_email'
    ? 'Account Email'
    : purpose === 'shelter_email'
    ? 'Shelter Email'
    : 'Provider Email';

  const subject = isBangla
    ? `প্রাণোরা — আপনার ${purposeLabel} যাচাই করুন (${code})`
    : `Pranora — Verify your ${purposeLabel} (${code})`;

  const safeEmail = escapeHtml(email);
  const safeCode = escapeHtml(code);
  const safeUrl = escapeHtml(verifyUrl);

  const html = isBangla
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">প্রাণোরা (Pranora)</h2>
        <p>হ্যালো,</p>
        <p><strong>${safeEmail}</strong> ঠিকানাটি আপনার ${purposeLabel} হিসেবে যাচাই করতে নিচের ৬ সংখ্যার কোডটি ব্যবহার করুন অথবা বাটনে ক্লিক করুন:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">ইমেইল যাচাই করুন</a>
        </p>
        <p style="font-size: 12px; color: #526056;">এই কোড ও লিংকটি ১০ মিনিটের জন্য বৈধ। আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।</p>
      </div>
    `.trim()
    : `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
        <h2 style="margin-top: 0; color: #1f5c37;">Pranora</h2>
        <p>Hello,</p>
        <p>To verify <strong>${safeEmail}</strong> as your ${purposeLabel}, enter the 6-digit code below or click the verification button:</p>
        <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
        </div>
        <p style="text-align: center; margin: 24px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">Verify Email Address</a>
        </p>
        <p style="font-size: 12px; color: #526056;">This code and link expire in 10 minutes. If you did not request this, you can safely ignore this email.</p>
      </div>
    `.trim();

  const text = isBangla
    ? `প্রাণোরা ইমেইল যাচাইকরণ কোড: ${code}\nযাচাই লিংক: ${verifyUrl}\nএই কোডটি ১০ মিনিটের মধ্যে মেয়াদোত্তীর্ণ হবে।`
    : `Your Pranora verification code is: ${code}\nOr verify using this link: ${verifyUrl}\nThis code and link expire in 10 minutes.`;

  return { subject, html, text };
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ provider: 'resend' | 'console_dev'; messageId?: string }> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const fromAddress = Deno.env.get('EMAIL_FROM')?.trim() || 'Pranora <no-reply@pranora.com.bd>';

  if (resendApiKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Email delivery failed (${resp.status}): ${errText}`);
    }

    const result = await resp.json().catch(() => ({}));
    return { provider: 'resend', messageId: result?.id };
  }

  console.log(
    `[DEV Email Verification] To: ${params.to} | Subject: ${params.subject}\n${params.text}`
  );
  return { provider: 'console_dev' };
}

function resolveSafeBaseUrl(requestedBaseUrl?: string): string {
  const configured =
    Deno.env.get('APP_BASE_URL')?.trim() ||
    Deno.env.get('NEXT_PUBLIC_APP_URL')?.trim() ||
    'http://localhost:3000';

  if (!requestedBaseUrl) {
    return configured.replace(/\/+$/, '');
  }

  try {
    const parsed = new URL(requestedBaseUrl);
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      ALLOWED_ORIGINS.includes(parsed.origin) ||
      parsed.origin === configured
    ) {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid requested URL and fall back to configured origin
  }

  return configured.replace(/\/+$/, '');
}

serve(async (req) => {
  const reqCorsHeaders = buildCorsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: reqCorsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const bearerToken = authHeader.slice('Bearer '.length).trim();
    const isServiceRole = Boolean(supabaseServiceKey && bearerToken === supabaseServiceKey);

    let callerUserId: string | null = null;
    if (!isServiceRole) {
      const { data: userData, error: authErr } = await supabase.auth.getUser(bearerToken);
      if (authErr || !userData?.user) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized' }),
          { status: 401, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      callerUserId = userData.user.id;
    }

    const payload: RequestVerificationPayload = await req.json();
    const action = payload.action || 'request_verification';

    if (action === 'send_custom') {
      if (!isServiceRole) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: custom emails require service_role authorization' }),
          { status: 403, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!payload.email || !payload.subject || (!payload.html && !payload.text)) {
        return new Response(
          JSON.stringify({ error: 'email, subject, and html/text are required' }),
          { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const delivery = await deliverEmail({
        to: payload.email.trim().toLowerCase(),
        subject: payload.subject,
        html: payload.html || payload.text || '',
        text: payload.text || payload.subject,
      });

      return new Response(
        JSON.stringify({ success: true, delivery: delivery.provider, messageId: delivery.messageId }),
        { status: 200, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!callerUserId) {
      return new Response(
        JSON.stringify({ error: 'Authenticated user JWT required to request verification' }),
        { status: 401, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const normalizedEmail = (payload.email || '').trim().toLowerCase();
    const purpose: VerificationPurpose = payload.purpose || 'account_email';
    const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'bn';
    const providerId = payload.providerId || null;

    if (!normalizedEmail) {
      return new Response(
        JSON.stringify({ error: 'Email address is required' }),
        { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const code = generateSixDigitCode();
    const linkToken = generateSecureToken();

    const { data: challenge, error: challengeErr } = await supabase.rpc(
      'create_email_verification_challenge',
      {
        p_user_id: callerUserId,
        p_email: normalizedEmail,
        p_purpose: purpose,
        p_provider_id: providerId,
        p_code: code,
        p_token: linkToken,
        p_ttl_minutes: 10,
      }
    );

    if (challengeErr || !challenge) {
      return new Response(
        JSON.stringify({ error: challengeErr?.message || 'Unable to initiate email verification' }),
        { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const baseUrl = resolveSafeBaseUrl(payload.appBaseUrl);
    const verifyUrl = `${baseUrl}/${locale}/verify-email?token=${encodeURIComponent(linkToken)}`;

    const emailContent = buildVerificationEmail({
      locale,
      email: normalizedEmail,
      code,
      verifyUrl,
      purpose,
    });

    const delivery = await deliverEmail({
      to: normalizedEmail,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
    });

    return new Response(
      JSON.stringify({
        success: true,
        verificationId: challenge.verification_id,
        email: challenge.email,
        purpose: challenge.purpose,
        expiresAt: challenge.expires_at,
        delivery: delivery.provider,
      }),
      { status: 200, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Error in send-email edge function:', error);
    return new Response(
      JSON.stringify({ error: error?.message || 'Internal server error' }),
      { status: 500, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
