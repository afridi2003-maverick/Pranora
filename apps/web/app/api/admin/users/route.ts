import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, sanitizeSearch } from '../../../../lib/adminAuth';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { supabaseAdmin } = ctx;
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get('pageSize') || 15)));
  const search = sanitizeSearch(searchParams.get('search'));
  const statusFilter = searchParams.get('status') || 'all';
  const roleFilter = searchParams.get('role') || 'all';

  let query = supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, phone, locale, created_at, updated_at, account_status', {
      count: 'exact',
    })
    .order('created_at', { ascending: false });

  if (search) {
    query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
  }

  if (statusFilter !== 'all' && ['active', 'suspended', 'blocked'].includes(statusFilter)) {
    query = query.eq('account_status', statusFilter);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let { data: profiles, count, error } = await query.range(from, to);

  // Graceful fallback if account_status column migration hasn't been pushed yet
  if (error && error.message?.includes('account_status')) {
    let fallbackQuery = supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, phone, locale, created_at, updated_at', { count: 'exact' })
      .order('created_at', { ascending: false });
    if (search) {
      fallbackQuery = fallbackQuery.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`
      );
    }
    const fb = await fallbackQuery.range(from, to);
    profiles = (fb.data || []).map((p: any) => ({ ...p, account_status: 'active' }));
    count = fb.count;
    error = fb.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const userIds = (profiles || []).map((p: any) => p.id);
  let rolesMap = new Map<string, Array<{ role: string; status: string }>>();

  if (userIds.length > 0) {
    const { data: roleRows } = await supabaseAdmin
      .from('user_roles')
      .select('user_id, role, status')
      .in('user_id', userIds);

    for (const r of roleRows || []) {
      const existing = rolesMap.get(r.user_id) || [];
      existing.push({ role: r.role, status: r.status });
      rolesMap.set(r.user_id, existing);
    }
  }

  let enriched = (profiles || []).map((p: any) => ({
    ...p,
    roles: rolesMap.get(p.id) || [{ role: 'owner', status: 'verified' }],
  }));

  if (roleFilter !== 'all') {
    enriched = enriched.filter((u: any) =>
      u.roles.some((r: { role: string }) => r.role === roleFilter)
    );
  }

  return NextResponse.json({
    users: enriched,
    total: count ?? enriched.length,
    page,
    pageSize,
  });
}
