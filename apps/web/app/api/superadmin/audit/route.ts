import { NextRequest, NextResponse } from 'next/server';
import { AUDIT_ACTIONS, AUDIT_TABLES, hidePersonalData } from '../../../../lib/adminAudit';
import { isUuid, readPaging, requireAdmin, serverError } from '../../../../lib/adminAuth';
import { ADMIN_ROLES } from '../../../../lib/adminRoles';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Midnight in Bangladesh at the start of the given day, or null when it is not a real date. */
function dhakaMidnight(day: string | null, addDays = 0): string | null {
  if (!day || !DAY.test(day)) return null;
  const time = Date.parse(`${day}T00:00:00+06:00`);
  return Number.isNaN(time) ? null : new Date(time + addDays * 86_400_000).toISOString();
}

/** For admins too. Personal data is taken out of the entries. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const params = new URL(req.url).searchParams;
  const { page, pageSize, from, to } = readPaging(params, 25, 100);
  const actor = params.get('actor');
  const action = params.get('action');
  const table = params.get('table');
  const since = dhakaMidnight(params.get('from'));
  const until = dhakaMidnight(params.get('to'), 1);

  let query = ctx.supabaseAdmin
    .from('audit_logs')
    .select(
      'id, actor_id, action, table_name, record_id, old_data, new_data, created_at, profiles:actor_id(full_name)',
      { count: 'exact' }
    );

  if (isUuid(actor)) {
    query = query.eq('actor_id', actor);
  } else if (actor === 'admins') {
    const { data, error } = await ctx.supabaseAdmin
      .from('user_roles')
      .select('user_id')
      .in('role', [...ADMIN_ROLES]);
    if (error) return serverError('list admins for audit', error);
    query = query.in('actor_id', [...new Set((data ?? []).map((r) => r.user_id as string))]);
  }
  if ((AUDIT_ACTIONS as readonly unknown[]).includes(action)) query = query.eq('action', action);
  if ((AUDIT_TABLES as readonly unknown[]).includes(table)) query = query.eq('table_name', table);
  if (since) query = query.gte('created_at', since);
  if (until) query = query.lt('created_at', until);

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (error && error.code !== 'PGRST103') return serverError('read audit log', error);

  const rows = (data ?? []) as unknown as Array<{
    old_data: unknown;
    new_data: unknown;
    profiles: { full_name: string | null } | null;
    [key: string]: unknown;
  }>;
  return NextResponse.json({
    logs: rows.map(({ profiles, ...row }) => ({
      ...row,
      actor_name: profiles?.full_name ?? null,
      old_data: hidePersonalData(row.old_data),
      new_data: hidePersonalData(row.new_data),
    })),
    total: count ?? 0,
    page,
    pageSize,
  });
}
