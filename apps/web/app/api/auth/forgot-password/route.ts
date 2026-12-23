import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { forgotPasswordSchema, resetPasswordSchema } from '@pranora/validation';
import { checkRateLimit, getClientIp } from '../../../../lib/rate-limit';
import { appendAuditLog, getStore, saveStore } from '../../../../lib/server-store';
import { readSmtpConfigFromEnv, sendMailViaSmtp } from '../../../../lib/smtp';

export const runtime = 'nodejs';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = body.action === 'reset' ? 'reset' : 'request';
  const emailRaw = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (action === 'request') {
    const limit = checkRateLimit(`forgot:${ip}:${emailRaw}`, 3, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many reset requests. Wait ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const parsed = forgotPasswordSchema.safeParse({
      email: emailRaw,
      locale: body.locale === 'en' ? 'en' : 'bn',
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Valid email is required.' },
        { status: 400 }
      );
    }

    const store = await getStore();
    const user = store.users.find((u) => u.email === parsed.data.email);

    if (!user) {
      // Do not reveal account existence
      return NextResponse.json({
        success: true,
        message: 'If an account exists for this email, a 6-digit reset code has been sent.',
      });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const resetId = crypto.randomUUID();
    const nowMs = Date.now();

    store.passwordResets = store.passwordResets.filter((r) => r.email !== user.email);
    store.passwordResets.push({
      id: resetId,
      userId: user.id,
      email: user.email,
      codeHash: sha256(`${resetId}:${user.email}:${code}`),
      attempts: 0,
      maxAttempts: 5,
      expiresAtMs: nowMs + 10 * 60_000,
      createdAtMs: nowMs,
    });
    saveStore(store);

    const smtp = readSmtpConfigFromEnv();
    const isBn = parsed.data.locale === 'bn';
    if (smtp) {
      await sendMailViaSmtp(smtp, {
        to: user.email,
        subject: isBn
          ? `প্রাণোরা — পাসওয়ার্ড রিসেট কোড (${code})`
          : `Pranora — Password Reset Code (${code})`,
        text: isBn
          ? `আপনার পাসওয়ার্ড রিসেট কোড: ${code} (১০ মিনিটের জন্য বৈধ)।`
          : `Your Pranora password reset code is: ${code} (valid for 10 minutes).`,
        html: `<p>${isBn ? 'আপনার পাসওয়ার্ড রিসেট কোড:' : 'Your Pranora password reset code:'}</p><h2>${code}</h2>`,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: 'If an account exists for this email, a 6-digit reset code has been sent.',
      ...(process.env.NODE_ENV !== 'production' && !smtp ? { demoCode: code } : {}),
    });
  }

  const parsed = resetPasswordSchema.safeParse({
    email: emailRaw,
    code: body.code,
    newPassword: body.newPassword,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid password reset payload.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const entry = store.passwordResets.find((r) => r.email === parsed.data.email);
  if (!entry) {
    return NextResponse.json(
      { error: 'No active password reset code found. Request a new one.' },
      { status: 400 }
    );
  }

  if (entry.expiresAtMs <= Date.now()) {
    store.passwordResets = store.passwordResets.filter((r) => r.id !== entry.id);
    saveStore(store);
    return NextResponse.json(
      { error: 'Reset code has expired. Please request a new one.' },
      { status: 400 }
    );
  }

  if (entry.attempts >= entry.maxAttempts) {
    return NextResponse.json(
      { error: 'Too many invalid attempts. Request a new reset code.' },
      { status: 429 }
    );
  }

  const expectedHash = sha256(`${entry.id}:${entry.email}:${parsed.data.code}`);
  if (expectedHash !== entry.codeHash) {
    entry.attempts += 1;
    saveStore(store);
    return NextResponse.json(
      { error: `Invalid reset code (${Math.max(0, entry.maxAttempts - entry.attempts)} attempts remaining).` },
      { status: 400 }
    );
  }

  const user = store.users.find((u) => u.id === entry.userId);
  if (!user) {
    return NextResponse.json({ error: 'User account not found.' }, { status: 404 });
  }

  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  user.updatedAt = new Date().toISOString();
  store.passwordResets = store.passwordResets.filter((r) => r.id !== entry.id);

  appendAuditLog(store, {
    actorId: user.id,
    actorName: user.fullName,
    actorPhone: user.phone,
    action: 'PASSWORD_RESET',
    tableName: 'profiles',
    recordId: user.id,
    newData: { email: user.email },
    ipAddress: ip,
  });
  saveStore(store);

  return NextResponse.json({
    success: true,
    message: 'Password updated successfully. You can now sign in.',
  });
}
