import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { resolvePublicSupabaseConfig } from '@pranora/api';
import { signSessionJwt } from '../../../../lib/jwt';
import {
  attachSessionCookie,
  clearSessionCookie,
  requireAuth,
} from '../../../../lib/server-auth';
import { getStore, toPublicUser } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    const res = auth.response;
    clearSessionCookie(res);
    return res;
  }

  const store = await getStore();
  const stored = store.users.find((u) => u.id === auth.ctx.user.sub);
  if (stored) {
    return NextResponse.json({
      authenticated: true,
      user: toPublicUser(stored),
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: auth.ctx.user.sub,
      fullName: auth.ctx.user.fullName,
      email: auth.ctx.user.email,
      phone: auth.ctx.user.phone,
      emailVerified: true,
      role: auth.ctx.user.role,
      roles: auth.ctx.user.roles,
      status: 'active',
    },
  });
}

/**
 * Bridges a live Supabase Auth JWT into an HttpOnly session cookie for Next.js middleware.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { supabaseAccessToken?: string };
  const accessToken = body.supabaseAccessToken?.trim();
  if (!accessToken) {
    return NextResponse.json({ error: 'supabaseAccessToken is required' }, { status: 400 });
  }

  const { url, key, isConfigured } = resolvePublicSupabaseConfig();
  if (!isConfigured) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 400 });
  }

  const sb = createClient(url, key);
  const { data, error } = await sb.auth.getUser(accessToken);
  if (error || !data?.user) {
    return NextResponse.json({ error: 'Invalid Supabase session token' }, { status: 401 });
  }

  const sbUser = data.user;
  const { data: roleRows } = await sb
    .from('user_roles')
    .select('role, status')
    .eq('user_id', sbUser.id)
    .eq('status', 'verified');

  const roles = (roleRows ?? []).map((r: { role: string }) => r.role);
  const isAdmin = roles.includes('admin');

  const token = await signSessionJwt({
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
  });

  const res = NextResponse.json({
    success: true,
    user: {
      id: sbUser.id,
      email: sbUser.email ?? null,
      phone: sbUser.phone ?? null,
      role: isAdmin ? 'admin' : 'user',
      roles: roles.length > 0 ? roles : ['owner'],
    },
  });
  attachSessionCookie(res, token);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  clearSessionCookie(res);
  return res;
}
