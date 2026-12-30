import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { isAdminRole } from './adminRoles';

export interface AdminAuthContext {
  adminUser: User;
  isSuperAdmin: boolean;
  /** Uses the service key, which skips row level security. */
  supabaseAdmin: SupabaseClient;
  /** Acts as the signed-in admin, so the database checks their rights itself. */
  asUser: SupabaseClient;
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

export function getClientIp(req: Request): string | null {
  // Vercel sets x-real-ip itself. In x-forwarded-for only the last entry was added by our
  // own proxy; everything before it is whatever the caller typed.
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  return req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || null;
}

export function getSupabaseAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Server Supabase configuration missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
  }

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next.js would otherwise keep old answers and serve them again
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}

export function getSupabaseUserClient(token: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error('Server Supabase configuration missing');

  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });
}

export function extractBearerToken(req: NextRequest): string | null {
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
    console.error('[auth] server configuration', err);
    return NextResponse.json(
      { error: 'The server is not set up yet. Please try again later.' },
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

/** Allows verified admins and super admins whose account is active: 401 or 403 for anyone else. */
export async function requireAdmin(
  req: NextRequest
): Promise<AdminAuthContext | NextResponse> {
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;

  const { user, supabaseAdmin } = authResult;

  const [rolesRes, profileRes] = await Promise.all([
    supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('status', 'verified'),
    supabaseAdmin
      .from('profiles')
      .select('account_status, is_blocked')
      .eq('id', user.id)
      .maybeSingle(),
  ]);
  if (rolesRes.error) return serverError('admin role check', rolesRes.error);
  if (profileRes.error) return serverError('admin account check', profileRes.error);

  const roles = (rolesRes.data ?? []).map((r) => r.role as string);
  const isActive = profileRes.data?.account_status === 'active' && !profileRes.data.is_blocked;
  if (!isActive || !roles.some(isAdminRole)) {
    return NextResponse.json(
      { error: 'Forbidden: verified admin role required.' },
      { status: 403 }
    );
  }

  return {
    adminUser: user,
    isSuperAdmin: roles.includes('superadmin'),
    supabaseAdmin,
    asUser: getSupabaseUserClient(extractBearerToken(req) ?? ''),
    ipAddress: getClientIp(req),
  };
}

/** Allows super admins only. */
export async function requireSuperAdmin(
  req: NextRequest
): Promise<AdminAuthContext | NextResponse> {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse || ctx.isSuperAdmin) return ctx;
  return NextResponse.json({ error: 'Forbidden: super admin role required.' }, { status: 403 });
}

/** Reasons the database gives when it refuses an admin change, safe to show to the caller. */
const REFUSALS: Record<string, number> = {
  only_admin: 403,
  only_superadmin: 403,
  cannot_change_self: 400,
  last_superadmin: 409,
  remove_admin_role_first: 409,
  reason_required: 400,
  user_not_found: 404,
  role_not_found: 404,
  not_an_admin: 404,
  account_not_active: 409,
};

/** Turns a refused admin change into its reason code; anything unexpected stays a plain 500. */
export function adminChangeError(context: string, error: { message: string }): NextResponse {
  const status = REFUSALS[error.message];
  return status
    ? NextResponse.json({ error: error.message, code: error.message }, { status })
    : serverError(context, error);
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
  const { error } = await ctx.supabaseAdmin.from('audit_logs').insert({
    actor_id: ctx.adminUser.id,
    action,
    table_name: tableName,
    record_id: isUuid(recordId) ? recordId : null,
    old_data: oldData ?? null,
    new_data: newData ?? null,
    ip_address: ctx.ipAddress,
  });
  // The action itself already happened, so report the missing log entry instead of failing.
  if (error) console.error(`[audit] could not record ${action} on ${tableName}`, error.message);
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function badRequest(error: string, status = 400): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** Logs the real cause for us and tells the caller only that it failed. */
export function serverError(context: string, cause: unknown): NextResponse {
  console.error(`[admin] ${context}`, cause);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

/** The request body when it is a JSON object, otherwise null. */
export async function readJsonObject(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/** Page number and row range from the query string; nonsense values fall back to the defaults. */
export function readPaging(params: URLSearchParams, defaultSize: number, maxSize: number) {
  const int = (name: string, fallback: number, max: number) => {
    const n = Number.parseInt(params.get(name) ?? '', 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : fallback;
  };
  const page = int('page', 1, 100_000);
  const pageSize = int('pageSize', defaultSize, maxSize);
  return { page, pageSize, from: (page - 1) * pageSize, to: page * pageSize - 1 };
}

export function sanitizeSearch(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/[%_,()]/g, '').trim().slice(0, 80);
}
