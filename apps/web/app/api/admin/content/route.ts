import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  isUuid,
  logAdminAudit,
  readJsonObject,
  readPaging,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

interface ContentAction {
  /** Values the action writes. */
  set: Record<string, unknown>;
  /** The action applies only while `column` holds one of these values. */
  when: { column: string; values: Array<string | boolean> };
}

interface ContentKind {
  table: string;
  actions: Record<string, ContentAction>;
}

const CONTENT = new Map<string, ContentKind>([
  [
    'adoption',
    {
      table: 'adoption_listings',
      actions: {
        approve: {
          set: { status: 'available' },
          when: { column: 'status', values: ['draft', 'withdrawn', 'removed'] },
        },
        reject: {
          set: { status: 'removed' },
          when: { column: 'status', values: ['draft', 'available', 'withdrawn'] },
        },
      },
    },
  ],
  [
    'rescue',
    {
      table: 'animal_reports',
      actions: {
        approve: {
          set: { status: 'under_review' },
          when: { column: 'status', values: ['submitted', 'rejected'] },
        },
        reject: {
          set: { status: 'rejected' },
          when: { column: 'status', values: ['submitted', 'under_review'] },
        },
      },
    },
  ],
  [
    'reviews',
    {
      table: 'reviews',
      actions: {
        hide: { set: { is_hidden: true }, when: { column: 'is_hidden', values: [false] } },
        unhide: { set: { is_hidden: false }, when: { column: 'is_hidden', values: [true] } },
      },
    },
  ],
  [
    'suggestions',
    {
      table: 'clinic_suggestions',
      actions: {
        approve: {
          set: { status: 'verified' },
          when: { column: 'status', values: ['draft', 'pending', 'rejected'] },
        },
        reject: {
          set: { status: 'rejected' },
          when: { column: 'status', values: ['draft', 'pending', 'verified'] },
        },
      },
    },
  ],
  [
    'providers',
    {
      table: 'providers',
      actions: {
        approve: {
          set: { verification: 'verified' },
          when: { column: 'verification', values: ['draft', 'pending', 'rejected', 'suspended'] },
        },
        reject: {
          set: { verification: 'rejected', verified_at: null },
          when: { column: 'verification', values: ['draft', 'pending', 'verified', 'suspended'] },
        },
      },
    },
  ],
]);

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type') || 'adoption';
  const kind = CONTENT.get(type);
  if (!kind) return badRequest('Invalid content type.');

  const { page, pageSize, from, to } = readPaging(searchParams, 15, 50);
  const { data, count, error } = await ctx.supabaseAdmin
    .from(kind.table)
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, to);

  // Asking for a page past the end is not an error; it is just empty.
  if (error && error.code !== 'PGRST103') return serverError(`list ${kind.table}`, error);

  return NextResponse.json({ type, items: data ?? [], total: count ?? 0, page, pageSize });
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  const kind = CONTENT.get(String(body?.type));
  if (!body || !kind || !isUuid(body.id)) return badRequest('Invalid content type or ID.');

  const name = String(body.action);
  const action = Object.hasOwn(kind.actions, name) ? kind.actions[name] : undefined;
  if (!action) return badRequest('This action is not available for this content.');

  const { data: before, error: readError } = await ctx.supabaseAdmin
    .from(kind.table)
    .select('*')
    .eq('id', body.id)
    .maybeSingle();
  if (readError) return serverError(`read ${kind.table}`, readError);
  if (!before) return badRequest('This record no longer exists.', 404);

  const { column, values } = action.when;
  const patch = { ...action.set };
  if (patch.verification === 'verified') patch.verified_at = new Date().toISOString();

  const { data: changed, error } = await ctx.supabaseAdmin
    .from(kind.table)
    .update(patch)
    .eq('id', body.id)
    .in(column, values)
    .select('id');
  if (error) return serverError(`${name} ${kind.table}`, error);
  if (!changed?.length) {
    return badRequest(`Not possible while this record is "${before[column]}".`, 409);
  }

  await logAdminAudit(
    ctx,
    `CONTENT_${name.toUpperCase()}`,
    kind.table,
    body.id,
    { [column]: before[column] },
    patch
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { searchParams } = new URL(req.url);
  const kind = CONTENT.get(searchParams.get('type') ?? '');
  const id = searchParams.get('id');
  if (!kind || !isUuid(id)) return badRequest('Invalid content type or ID.');

  const { data: deleted, error } = await ctx.supabaseAdmin
    .from(kind.table)
    .delete()
    .eq('id', id)
    .select('*');
  if (error?.code === '23503') {
    return badRequest('Other records depend on this one, so it cannot be deleted. Reject it instead.', 409);
  }
  if (error) return serverError(`delete ${kind.table}`, error);
  if (!deleted?.length) return badRequest('This record no longer exists.', 404);

  const { status, verification, is_hidden, created_at } = deleted[0];
  await logAdminAudit(
    ctx,
    'CONTENT_DELETE',
    kind.table,
    id,
    { status, verification, is_hidden, created_at },
    null
  );
  return NextResponse.json({ success: true });
}
