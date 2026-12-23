import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolvePublicSupabaseConfig } from '@pranora/api';
import {
  DEFAULT_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  verifySessionJwt,
  type SessionJwtPayload,
} from './jwt';
import { getStore } from './server-store';

export interface AuthenticatedContext {
  user: SessionJwtPayload;
  token: string;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization') || req.headers.get('Authorization');
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) return token;
  }

  try {
    const cookieToken = cookies().get(SESSION_COOKIE_NAME)?.value;
    return cookieToken?.trim() || null;
  } catch {
    return null;
  }
}

export async function authenticateRequest(
  req: Request
): Promise<AuthenticatedContext | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  // 1. Verify our signed HS256 session JWT
  const payload = await verifySessionJwt(token);
  if (payload) {
    // Also verify user wasn't blocked/deleted in the store
    const store = await getStore();
    const storedUser = store.users.find((u) => u.id === payload.sub);
    if (storedUser) {
      if (storedUser.status !== 'active') {
        return null;
      }
      return {
        token,
        user: {
          ...payload,
          role: storedUser.role,
          fullName: storedUser.fullName,
        },
      };
    }

    // User may have originated from Supabase Auth session bridge
    const { isConfigured } = resolvePublicSupabaseConfig();
    if (isConfigured) {
      return { token, user: payload };
    }
    return null;
  }

  // 2. If token is a Supabase Access JWT, verify directly against Supabase Auth
  const { url, key, isConfigured } = resolvePublicSupabaseConfig();
  if (!isConfigured) return null;

  try {
    const sb = createClient(url, key);
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data?.user) return null;

    const sbUser = data.user;
    const { data: roleRows } = await sb
      .from('user_roles')
      .select('role, status')
      .eq('user_id', sbUser.id)
      .eq('status', 'verified');

    const roles = (roleRows ?? []).map((r: { role: string }) => r.role);
    const isAdmin = roles.includes('admin');

    return {
      token,
      user: {
        sub: sbUser.id,
        email: sbUser.email ?? null,
        phone: sbUser.phone ?? null,
        fullName:
          (sbUser.user_metadata?.full_name as string | undefined) ??
          sbUser.email ??
          sbUser.phone ??
          null,
        role: isAdmin ? 'admin' : 'user',
        roles: roles.length > 0 ? roles : ['owner'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    };
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: Request
): Promise<
  | { ok: true; ctx: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const ctx = await authenticateRequest(req);
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: authentication required' },
        { status: 401 }
      ),
    };
  }
  return { ok: true, ctx };
}

export async function requireAdmin(
  req: Request
): Promise<
  | { ok: true; ctx: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth;

  if (auth.ctx.user.role !== 'admin' && !auth.ctx.user.roles.includes('admin')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: admin access required' },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DEFAULT_SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.delete(SESSION_COOKIE_NAME);
}
