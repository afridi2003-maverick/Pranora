import { NextRequest, NextResponse } from 'next/server';
import { ArticleInputSchema } from '@pranora/validation';
import {
  badRequest,
  isUuid,
  logAdminAudit,
  readJsonObject,
  readPaging,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

const SLUG_TAKEN = 'slug_taken';

/** Lists every article, published or not. */
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const { from, to } = readPaging(new URL(req.url).searchParams, 15, 50);
  const { data, count, error } = await ctx.supabaseAdmin
    .from('articles')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  // Asking for a page past the end is not an error; it is just empty.
  if (error && error.code !== 'PGRST103') return serverError('list articles', error);
  return NextResponse.json({ items: data ?? [], total: count ?? 0 });
}

/** Adds an article, or changes the one with `id`. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  const input = ArticleInputSchema.safeParse(body?.article);
  if (!body || !input.success) return badRequest('Invalid article.');
  if (body.id != null && !isUuid(body.id)) return badRequest('Invalid article ID.');

  const articles = ctx.supabaseAdmin.from('articles');
  const { data, error } = await (body.id
    ? articles
        .update({ ...input.data, updated_at: new Date().toISOString() })
        .eq('id', body.id)
        .select('id')
    : // A new article stays hidden until an admin publishes it
      articles
        .insert({ ...input.data, author_id: ctx.adminUser.id, published_at: null })
        .select('id'));
  if (error?.code === '23505') return badRequest(SLUG_TAKEN, 409);
  if (error) return serverError('save article', error);
  if (!data?.length) return badRequest('This article no longer exists.', 404);

  const { slug, title_en } = input.data;
  await logAdminAudit(ctx, body.id ? 'ARTICLE_EDIT' : 'ARTICLE_ADD', 'articles', data[0]!.id, null, {
    slug,
    title_en,
  });
  return NextResponse.json({ id: data[0]!.id });
}

/** Publishes an article or hides it again. */
export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body || !isUuid(body.id) || typeof body.published !== 'boolean') {
    return badRequest('Invalid article ID or state.');
  }
  const published_at = body.published ? new Date().toISOString() : null;
  const { data, error } = await ctx.supabaseAdmin
    .from('articles')
    .update({ published_at })
    .eq('id', body.id)
    .select('id');
  if (error) return serverError('publish article', error);
  if (!data?.length) return badRequest('This article no longer exists.', 404);

  await logAdminAudit(
    ctx,
    body.published ? 'ARTICLE_PUBLISH' : 'ARTICLE_UNPUBLISH',
    'articles',
    body.id,
    null,
    { published_at }
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const id = new URL(req.url).searchParams.get('id');
  if (!isUuid(id)) return badRequest('Invalid article ID.');
  const { data, error } = await ctx.supabaseAdmin
    .from('articles')
    .delete()
    .eq('id', id)
    .select('slug, title_en');
  if (error) return serverError('delete article', error);
  if (!data?.length) return badRequest('This article no longer exists.', 404);

  await logAdminAudit(ctx, 'ARTICLE_DELETE', 'articles', id, data[0], null);
  return NextResponse.json({ success: true });
}
