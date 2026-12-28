import { NextRequest, NextResponse } from 'next/server';
import { readPaging, requireAdmin, sanitizeSearch, serverError } from '../../../../lib/adminAuth';
import { ACCOUNT_STATUSES, USER_ROLES } from '../../../../lib/adminRoles';

const COLUMNS = 'id, full_name, email, phone, locale, created_at, updated_at, account_status';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { supabaseAdmin } = ctx;
  const { searchParams } = new URL(req.url);
  const { page, pageSize, from, to } = readPaging(searchParams, 15, 50);
  const search = sanitizeSearch(searchParams.get('search'));
  const status = searchParams.get('status') ?? 'all';
  const role = searchParams.get('role') ?? 'all';
  const byRole = (USER_ROLES as readonly string[]).includes(role);

  // Filtering by role happens in the query, so pages and totals stay right.
  let query = supabaseAdmin
    .from('profiles')
    .select(byRole ? `${COLUMNS}, user_roles!user_roles_user_id_fkey!inner(role)` : COLUMNS, {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .order('id');

  if (byRole) query = query.eq('user_roles.role', role);
  if ((ACCOUNT_STATUSES as readonly string[]).includes(status)) {
    query = query.eq('account_status', status);
  }
  if (search) {
    query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
  }

  const { data, count, error } = await query.range(from, to);
  if (error && error.code !== 'PGRST103') return serverError('list users', error);

  const profiles = (data ?? []) as unknown as Array<{ id: string; user_roles?: unknown }>;
  const rolesByUser = new Map<string, Array<{ role: string; status: string }>>();

  if (profiles.length > 0) {
    const { data: roleRows, error: rolesError } = await supabaseAdmin
      .from('user_roles')
      .select('user_id, role, status')
      .in(
        'user_id',
        profiles.map((p) => p.id)
      );
    if (rolesError) return serverError('list user roles', rolesError);
    for (const r of roleRows ?? []) {
      rolesByUser.set(r.user_id, [
        ...(rolesByUser.get(r.user_id) ?? []),
        { role: r.role, status: r.status },
      ]);
    }
  }

  return NextResponse.json({
    users: profiles.map(({ user_roles: _filter, ...p }) => ({
      ...p,
      roles: rolesByUser.get(p.id) ?? [],
    })),
    total: count ?? 0,
    page,
    pageSize,
  });
}
