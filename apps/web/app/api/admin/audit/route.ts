import { NextRequest, NextResponse } from 'next/server';
import { readPaging, requireAdmin, serverError } from '../../../../lib/adminAuth';

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { page, pageSize, from, to } = readPaging(new URL(req.url).searchParams, 25, 100);
  const { data, count, error } = await ctx.supabaseAdmin
    .from('audit_logs')
    .select('id, actor_id, action, table_name, record_id, old_data, new_data, ip_address, created_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error && error.code !== 'PGRST103') return serverError('read audit log', error);

  return NextResponse.json({ logs: data ?? [], total: count ?? 0, page, pageSize });
}
