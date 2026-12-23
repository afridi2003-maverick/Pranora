import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, requireAdmin } from '../../../../lib/adminAuth';

const ALLOWED_TABLES = {
  adoption: 'adoption_listings',
  rescue: 'rescue_reports',
  reviews: 'reviews',
  providers: 'providers',
} as const;

type ContentType = keyof typeof ALLOWED_TABLES;

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { searchParams } = new URL(req.url);
  const type = (searchParams.get('type') || 'adoption') as ContentType;
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get('pageSize') || 15)));

  if (!(type in ALLOWED_TABLES)) {
    return NextResponse.json({ error: 'Invalid content type.' }, { status: 400 });
  }

  const table = ALLOWED_TABLES[type];
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await ctx.supabaseAdmin
    .from(table)
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    type,
    items: data || [],
    total: count ?? 0,
    page,
    pageSize,
  });
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  let body: {
    type: ContentType;
    id: string;
    action: 'approve' | 'reject' | 'hide' | 'unhide';
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (!body.type || !(body.type in ALLOWED_TABLES) || !/^[0-9a-f-]{36}$/i.test(body.id || '')) {
    return NextResponse.json({ error: 'Invalid content type or ID.' }, { status: 400 });
  }

  const table = ALLOWED_TABLES[body.type];
  let patch: Record<string, unknown> = {};

  if (body.type === 'adoption') {
    patch = { status: body.action === 'approve' ? 'published' : 'rejected' };
  } else if (body.type === 'rescue') {
    patch = { status: body.action === 'approve' ? 'triaged' : 'closed' };
  } else if (body.type === 'reviews') {
    patch = { is_hidden: body.action === 'hide' || body.action === 'reject' };
  } else if (body.type === 'providers') {
    patch = { verified: body.action === 'approve' };
  }

  const { error } = await ctx.supabaseAdmin.from(table).update(patch).eq('id', body.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAudit(ctx, `CONTENT_${body.action.toUpperCase()}`, table, body.id, null, patch);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { searchParams } = new URL(req.url);
  const type = (searchParams.get('type') || '') as ContentType;
  const id = searchParams.get('id') || '';

  if (!(type in ALLOWED_TABLES) || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid content type or ID.' }, { status: 400 });
  }

  const table = ALLOWED_TABLES[type];
  const { error } = await ctx.supabaseAdmin.from(table).delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAdminAudit(ctx, 'CONTENT_DELETE', table, id, null, { deleted: true });
  return NextResponse.json({ success: true });
}
