import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export interface AdminAuthContext {
  adminUser: User;
  supabaseAdmin: SupabaseClient;
  ipAddress: string | null;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple sliding-window in-memory rate limiter (zero extra dependencies).
 */
export function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (entry.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count, retryAfterSec: 0 };
}

export function getClientIp(req: NextRequest): string | null {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || null;
  return req.headers.get('x-real-ip') || null;
}

export function getSupabaseAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Server Supabase configuration missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
  }

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

/**
 * Verifies a valid Supabase JWT session token.
 * Returns 401 Unauthorized when missing, invalid, or expired.
 */
export async function requireAuth(
  req: NextRequest
): Promise<{ user: User; supabaseAdmin: SupabaseClient } | NextResponse> {
  const token = extractBearerToken(req);
  if (!token) {
    return NextResponse.json(
      { error: 'Authentication required. Missing Bearer token.' },
      { status: 401 }
    );
  }

  let supabaseAdmin: SupabaseClient;
  try {
    supabaseAdmin = getSupabaseAdminClient();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server configuration error' },
      { status: 500 }
    );
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return NextResponse.json(
      { error: 'Invalid or expired session token.' },
      { status: 401 }
    );
  }

  return { user: data.user, supabaseAdmin };
}

/**
 * Verifies both a valid JWT (401 if not) AND a verified `admin` role in `public.user_roles` (403 if not).
 */
export async function requireAdmin(
  req: NextRequest
): Promise<AdminAuthContext | NextResponse> {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;

  const { user, supabaseAdmin } = authResult;

  const { data: roleRows, error: roleError } = await supabaseAdmin
    .from('user_roles')
    .select('role, status')
    .eq('user_id', user.id)
    .eq('role', 'admin')
    .eq('status', 'verified')
    .limit(1);

  if (roleError || !roleRows || roleRows.length === 0) {
    return NextResponse.json(
      { error: 'Forbidden: verified admin role required.' },
      { status: 403 }
    );
  }

  return {
    adminUser: user,
    supabaseAdmin,
    ipAddress: getClientIp(req),
  };
}

/**
 * Records an admin action into `public.audit_logs`.
 */
export async function logAdminAudit(
  ctx: AdminAuthContext,
  action: string,
  tableName: string,
  recordId?: string | null,
  oldData?: Record<string, unknown> | null,
  newData?: Record<string, unknown> | null
): Promise<void> {
  try {
    await ctx.supabaseAdmin.from('audit_logs').insert({
      actor_id: ctx.adminUser.id,
      action,
      table_name: tableName,
      record_id: recordId && /^[0-9a-f-]{36}$/i.test(recordId) ? recordId : null,
      old_data: oldData ?? null,
      new_data: newData ?? null,
      ip_address: ctx.ipAddress,
    });
  } catch {
    // Do not crash primary action if audit insert fails
  }
}

export function sanitizeSearch(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/[%_,()]/g, '').trim().slice(0, 80);
}
