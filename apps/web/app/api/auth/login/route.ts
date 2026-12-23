import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { loginPasswordSchema } from '@pranora/validation';
import { DEFAULT_SESSION_TTL_SECONDS, signSessionJwt } from '../../../../lib/jwt';
import { checkRateLimit, getClientIp, resetRateLimit } from '../../../../lib/rate-limit';
import { attachSessionCookie } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore, toPublicUser } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  const rateKey = `login:${ip}:${rawEmail || 'anon'}`;
  const limit = checkRateLimit(rateKey, 5, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed login attempts. Please wait ${limit.retryAfterSeconds}s before trying again.`,
      },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const parsed = loginPasswordSchema.safeParse({
    email: rawEmail,
    password: body.password,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Valid email and password are required.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const user = store.users.find((u) => u.email === parsed.data.email.toLowerCase());

  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  if (user.status !== 'active') {
    return NextResponse.json(
      {
        error:
          user.suspendedReason ||
          `Your account is currently ${user.status}. Contact administrator support.`,
      },
      { status: 403 }
    );
  }

  const maint = store.settings.find((s) => s.key === 'system.maintenance_mode');
  if (maint?.value === true && user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Pranora is currently under maintenance. Only admins can sign in right now.' },
      { status: 503 }
    );
  }

  resetRateLimit(rateKey);

  const now = new Date().toISOString();
  user.lastActiveAt = now;
  user.updatedAt = now;
  appendAuditLog(store, {
    actorId: user.id,
    actorName: user.fullName,
    actorPhone: user.phone,
    action: 'LOGIN',
    tableName: 'profiles',
    recordId: user.id,
    newData: { email: user.email, role: user.role },
    ipAddress: ip,
  });
  saveStore(store);

  const publicUser = toPublicUser(user);
  const token = await signSessionJwt({
    sub: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    roles: publicUser.roles,
  });

  const isMobile = req.headers.get('x-client-platform') === 'mobile';
  const res = NextResponse.json({
    success: true,
    user: publicUser,
    ...(isMobile
      ? {
          token,
          expiresAt: new Date(Date.now() + DEFAULT_SESSION_TTL_SECONDS * 1000).toISOString(),
        }
      : {}),
  });

  if (!isMobile) {
    attachSessionCookie(res, token);
  }
  return res;
}
