import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { registerSchema } from '@pranora/validation';
import { normalizeBdPhone } from '@pranora/api';
import { signSessionJwt, DEFAULT_SESSION_TTL_SECONDS } from '../../../../lib/jwt';
import { checkRateLimit, getClientIp } from '../../../../lib/rate-limit';
import { attachSessionCookie } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore, toPublicUser } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`register:${ip}`, 5, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many registration attempts. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const rawPhone = typeof body.phone === 'string' && body.phone.trim()
    ? normalizeBdPhone(body.phone.trim())
    : '';

  const parsed = registerSchema.safeParse({
    fullName: body.fullName,
    email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : '',
    phone: rawPhone,
    password: body.password,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid registration data.' },
      { status: 400 }
    );
  }

  const store = await getStore();

  const regSetting = store.settings.find((s) => s.key === 'feature.registration_enabled');
  if (regSetting && regSetting.value === false) {
    return NextResponse.json(
      { error: 'New user registrations are temporarily disabled by the administrator.' },
      { status: 403 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const phone = rawPhone || null;

  if (store.users.some((u) => u.email === email)) {
    return NextResponse.json(
      { error: 'An account with this email already exists.' },
      { status: 409 }
    );
  }

  if (phone && store.users.some((u) => u.phone === phone)) {
    return NextResponse.json(
      { error: 'An account with this phone number already exists.' },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const now = new Date().toISOString();

  // Strictly enforce standard 'user' ('owner') role — never trust client role claims
  const newUser = {
    id: crypto.randomUUID(),
    fullName: parsed.data.fullName,
    email,
    phone,
    passwordHash,
    emailVerified: false,
    role: 'user' as const,
    extraRoles: [{ role: 'owner', status: 'verified' }],
    status: 'active' as const,
    suspendedReason: null,
    blockedAt: null,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(newUser);
  appendAuditLog(store, {
    actorId: newUser.id,
    actorName: newUser.fullName,
    actorPhone: newUser.phone,
    action: 'REGISTER',
    tableName: 'profiles',
    recordId: newUser.id,
    newData: { email: newUser.email, role: 'user' },
    ipAddress: ip,
  });
  saveStore(store);

  const publicUser = toPublicUser(newUser);
  const token = await signSessionJwt({
    sub: newUser.id,
    email: newUser.email,
    phone: newUser.phone,
    fullName: newUser.fullName,
    role: newUser.role,
    roles: publicUser.roles,
  });

  const isMobile = req.headers.get('x-client-platform') === 'mobile';
  const res = NextResponse.json(
    {
      success: true,
      user: publicUser,
      ...(isMobile
        ? {
            token,
            expiresAt: new Date(Date.now() + DEFAULT_SESSION_TTL_SECONDS * 1000).toISOString(),
          }
        : {}),
    },
    { status: 201 }
  );

  if (!isMobile) {
    attachSessionCookie(res, token);
  }
  return res;
}
