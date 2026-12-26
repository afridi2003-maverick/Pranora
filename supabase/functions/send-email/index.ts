// ============================================================
// Supabase Edge Function: send-email
// Generates verification OTP + link token, persists hashed challenge,
// and delivers localized (bn/en) verification & transactional emails
// via Gmail SMTP (SMTP_USER), Resend API, or console dev fallback.
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

type VerificationPurpose = 'account_email' | 'provider_email' | 'shelter_email';
type EmailLocale = 'bn' | 'en';
type EmailTemplateKey =
  | 'welcome'
  | 'role_verified'
  | 'booking_confirmed'
  | 'order_confirmed';

interface RequestVerificationPayload {
  action?: 'request_verification' | 'send_custom' | 'send_template';
  email?: string;
  purpose?: VerificationPurpose;
  providerId?: string | null;
  locale?: EmailLocale;
  appBaseUrl?: string;
  // Service-role custom email fields
  subject?: string;
  html?: string;
  text?: string;
  // Service-role transactional template fields
  templateKey?: EmailTemplateKey;
  templateData?: Record<string, string | number | boolean | null | undefined>;
}

/** The mailbox that sends our email. Empty when SMTP is not set up. */
const SENDER_EMAIL = Deno.env.get('SMTP_USER')?.trim() || '';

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

function wrapEmailLayout(locale: EmailLocale, title: string, bodyHtml: string): string {
  const brand = locale === 'bn' ? 'প্রাণোরা (Pranora)' : 'Pranora';
  const contactLabel = locale === 'bn' ? 'যোগাযোগ' : 'Support';
  const footerNote = SENDER_EMAIL ? `${brand} • ${contactLabel}: ${SENDER_EMAIL}` : brand;

  return `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #162018; background: #f8faf8; border-radius: 12px; border: 1px solid #d9e5dc;">
      <h2 style="margin-top: 0; color: #1f5c37;">${escapeHtml(title)}</h2>
      ${bodyHtml}
      <hr style="border: none; border-top: 1px solid #d9e5dc; margin: 24px 0 12px;" />
      <p style="font-size: 11px; color: #67766b; margin: 0;">${escapeHtml(footerNote)}</p>
    </div>
  `.trim();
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

  const bodyHtml = isBangla
    ? `
      <p>হ্যালো,</p>
      <p><strong>${safeEmail}</strong> ঠিকানাটি আপনার ${purposeLabel} হিসেবে যাচাই করতে নিচের ৬ সংখ্যার কোডটি ব্যবহার করুন অথবা বাটনে ক্লিক করুন:</p>
      <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
      </div>
      <p style="text-align: center; margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">ইমেইল যাচাই করুন</a>
      </p>
      <p style="font-size: 12px; color: #526056;">এই কোড ও লিংকটি ১০ মিনিটের জন্য বৈধ। আপনি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।</p>
    `
    : `
      <p>Hello,</p>
      <p>To verify <strong>${safeEmail}</strong> as your ${purposeLabel}, enter the 6-digit code below or click the verification button:</p>
      <div style="margin: 20px 0; padding: 16px; background: #ffffff; border: 1px dashed #2f6b45; border-radius: 10px; text-align: center;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #1f5c37;">${safeCode}</span>
      </div>
      <p style="text-align: center; margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; background: #2f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px;">Verify Email Address</a>
      </p>
      <p style="font-size: 12px; color: #526056;">This code and link expire in 10 minutes. If you did not request this, you can safely ignore this email.</p>
    `;

  const html = wrapEmailLayout(locale, isBangla ? 'প্রাণোরা (Pranora)' : 'Pranora', bodyHtml);
  const text = isBangla
    ? `প্রাণোরা ইমেইল যাচাইকরণ কোড: ${code}\nযাচাই লিংক: ${verifyUrl}\nএই কোডটি ১০ মিনিটের মধ্যে মেয়াদোত্তীর্ণ হবে।`
    : `Your Pranora verification code is: ${code}\nOr verify using this link: ${verifyUrl}\nThis code and link expire in 10 minutes.`;

  return { subject, html, text };
}

function buildTransactionalTemplate(params: {
  templateKey: EmailTemplateKey;
  locale: EmailLocale;
  data: Record<string, string | number | boolean | null | undefined>;
}): { subject: string; html: string; text: string } {
  const { templateKey, locale, data } = params;
  const isBangla = locale === 'bn';
  const name = escapeHtml(String(data.name || (isBangla ? 'ব্যবহারকারী' : 'there')));

  if (templateKey === 'welcome') {
    const subject = isBangla ? 'প্রাণোরায় আপনাকে স্বাগতম!' : 'Welcome to Pranora!';
    const body = isBangla
      ? `<p>প্রিয় ${name},</p><p>প্রাণোরায় যোগ দেওয়ার জন্য ধন্যবাদ! এখন আপনি ভেট অ্যাপয়েন্টমেন্ট, পোষা প্রাণীর স্বাস্থ্য রেকর্ড, দত্তক এবং জরুরি উদ্ধার সেবা ব্যবহার করতে পারবেন।</p>`
      : `<p>Hi ${name},</p><p>Welcome to Pranora! You can now manage pet health records, book vet visits, explore adoption listings, and access urgent rescue support.</p>`;
    return {
      subject,
      html: wrapEmailLayout(locale, subject, body),
      text: isBangla
        ? `প্রিয় ${String(data.name || 'ব্যবহারকারী')}, প্রাণোরায় আপনাকে স্বাগতম!`
        : `Hi ${String(data.name || 'there')}, welcome to Pranora!`,
    };
  }

  if (templateKey === 'role_verified') {
    const roleLabel = escapeHtml(String(data.roleLabel || data.role || 'Account'));
    const approved = Boolean(data.approved ?? true);
    const subject = isBangla
      ? approved
        ? `প্রাণোরা — আপনার ${roleLabel} ভূমিকা অনুমোদিত হয়েছে`
        : `প্রাণোরা — আপনার ${roleLabel} আবেদন আপডেট`
      : approved
      ? `Pranora — Your ${roleLabel} role is verified`
      : `Pranora — Update on your ${roleLabel} request`;
    const note = data.note ? `<p>${escapeHtml(String(data.note))}</p>` : '';
    const body = isBangla
      ? `<p>হ্যালো ${name},</p><p>${approved ? `অভিনন্দন! আপনার <strong>${roleLabel}</strong> ভূমিকা যাচাই সম্পন্ন হয়েছে।` : `আপনার <strong>${roleLabel}</strong> যাচাইয়ের আবেদনটি অনুমোদিত হয়নি।`}</p>${note}`
      : `<p>Hello ${name},</p><p>${approved ? `Congratulations! Your <strong>${roleLabel}</strong> role has been verified by our admin team.` : `Your <strong>${roleLabel}</strong> verification request was not approved.`}</p>${note}`;
    return {
      subject,
      html: wrapEmailLayout(locale, subject, body),
      text: `${subject}\n${String(data.note || '')}`.trim(),
    };
  }

  if (templateKey === 'booking_confirmed') {
    const code = escapeHtml(String(data.code || '—'));
    const startsAt = escapeHtml(String(data.startsAt || '—'));
    const subject = isBangla
      ? `প্রাণোরা — বুকিং নিশ্চিত (#${code})`
      : `Pranora — Booking Confirmed (#${code})`;
    const body = isBangla
      ? `<p>প্রিয় ${name},</p><p>আপনার বুকিং <strong>#${code}</strong> নিশ্চিত হয়েছে। সময়: <strong>${startsAt}</strong>।</p>`
      : `<p>Hi ${name},</p><p>Your booking <strong>#${code}</strong> is confirmed for <strong>${startsAt}</strong>.</p>`;
    return {
      subject,
      html: wrapEmailLayout(locale, subject, body),
      text: isBangla
        ? `আপনার বুকিং #${String(data.code || '')} নিশ্চিত হয়েছে (${String(data.startsAt || '')})।`
        : `Your Pranora booking #${String(data.code || '')} is confirmed for ${String(data.startsAt || '')}.`,
    };
  }

  const orderCode = escapeHtml(String(data.orderCode || '—'));
  const total = escapeHtml(String(data.total || '0'));
  const subject = isBangla
    ? `প্রাণোরা শপ — অর্ডার নিশ্চিত (#${orderCode})`
    : `Pranora Shop — Order Confirmed (#${orderCode})`;
  const body = isBangla
    ? `<p>প্রিয় ${name},</p><p>আপনার শপ অর্ডার <strong>#${orderCode}</strong> গৃহীত হয়েছে। মোট মূল্য: <strong>৳${total}</strong>।</p>`
    : `<p>Hi ${name},</p><p>Your shop order <strong>#${orderCode}</strong> has been placed. Total: <strong>৳${total}</strong>.</p>`;
  return {
    subject,
    html: wrapEmailLayout(locale, subject, body),
    text: isBangla
      ? `অর্ডার #${String(data.orderCode || '')} গৃহীত হয়েছে। মোট: ৳${String(data.total || '0')}`
      : `Order #${String(data.orderCode || '')} confirmed. Total: BDT ${String(data.total || '0')}`,
  };
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ provider: 'gmail_smtp' | 'resend' | 'console_dev'; messageId?: string }> {
  const smtpUser = SENDER_EMAIL;
  const smtpPass = Deno.env.get('SMTP_PASS')?.trim();
  const smtpHost = Deno.env.get('SMTP_HOST')?.trim() || 'smtp.gmail.com';
  const smtpPort = Number(Deno.env.get('SMTP_PORT')?.trim() || '465');
  const resendApiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const fromAddress =
    Deno.env.get('EMAIL_FROM')?.trim() ||
    `Pranora <${smtpUser || 'no-reply@localhost'}>`;

  // 1. Prefer Gmail / Custom SMTP when credentials are configured
  if (smtpUser && smtpPass) {
    const client = new SMTPClient({
      connection: {
        hostname: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 465,
        tls: smtpPort === 465,
        auth: {
          username: smtpUser,
          password: smtpPass,
        },
      },
    });

    try {
      await client.send({
        from: fromAddress,
        to: params.to,
        subject: params.subject,
        content: params.text,
        html: params.html,
      });
    } finally {
      await client.close();
    }

    return { provider: 'gmail_smtp' };
  }

  // 2. Fallback to Resend API if configured with a verified custom domain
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

  // 3. Local dev console fallback
  console.log(
    `[DEV Email Verification] From: ${fromAddress} | To: ${params.to} | Subject: ${params.subject}\n${params.text}`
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
    const locale: EmailLocale = payload.locale === 'en' ? 'en' : 'bn';

    if (action === 'send_custom' || action === 'send_template') {
      if (!isServiceRole) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: server role required' }),
          { status: 403, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const recipient = (payload.email || '').trim().toLowerCase();
      if (!recipient) {
        return new Response(
          JSON.stringify({ error: 'Recipient email is required' }),
          { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let subject = payload.subject || '';
      let html = payload.html || '';
      let text = payload.text || '';

      if (action === 'send_template') {
        if (!payload.templateKey) {
          return new Response(
            JSON.stringify({ error: 'templateKey is required' }),
            { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        const rendered = buildTransactionalTemplate({
          templateKey: payload.templateKey,
          locale,
          data: payload.templateData ?? {},
        });
        subject = rendered.subject;
        html = rendered.html;
        text = rendered.text;
      } else if (!subject || (!html && !text)) {
        return new Response(
          JSON.stringify({ error: 'email, subject, and html/text are required' }),
          { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const delivery = await deliverEmail({
        to: recipient,
        subject,
        html: html || text,
        text: text || subject,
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
