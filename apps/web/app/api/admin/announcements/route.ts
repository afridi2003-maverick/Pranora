import { NextRequest, NextResponse } from 'next/server';
import {
  badRequest,
  logAdminAudit,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

const BATCH = 500;

export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const body = await readJsonObject(req);
  if (!body) return badRequest('Invalid JSON body.');

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const titleBn = text(body.title_bn);
  const titleEn = text(body.title_en);
  const bodyBn = text(body.body_bn);
  const bodyEn = text(body.body_en);

  if ((!titleBn && !titleEn) || (!bodyBn && !bodyEn)) {
    return badRequest('Title and message body are required.');
  }
  if (Math.max(titleBn.length, titleEn.length) > 120) {
    return badRequest('The title can be at most 120 characters.');
  }
  if (Math.max(bodyBn.length, bodyEn.length) > 1000) {
    return badRequest('The message can be at most 1000 characters.');
  }

  // The API returns at most 1000 rows at a time, so walk through everyone in order of id.
  let recipients = 0;
  let lastId = '00000000-0000-0000-0000-000000000000';
  let failure: unknown = null;

  for (;;) {
    const { data: users, error } = await ctx.supabaseAdmin
      .from('profiles')
      .select('id')
      .gt('id', lastId)
      .order('id', { ascending: true })
      .limit(BATCH);
    failure = error;
    if (error || !users?.length) break;

    const { error: insertError } = await ctx.supabaseAdmin.from('notifications').insert(
      users.map((u: { id: string }) => ({
        user_id: u.id,
        title_bn: titleBn || titleEn,
        title_en: titleEn || titleBn,
        body_bn: bodyBn || bodyEn,
        body_en: bodyEn || bodyBn,
        channel: 'in_app',
        data: { type: 'announcement', sent_by: ctx.adminUser.id },
      }))
    );
    failure = insertError;
    if (insertError) break;

    recipients += users.length;
    lastId = users[users.length - 1]!.id;
  }

  if (recipients > 0) {
    await logAdminAudit(ctx, 'ANNOUNCEMENT_BROADCAST', 'notifications', null, null, {
      recipients,
      complete: !failure,
      title_en: titleEn || titleBn,
    });
  }
  if (failure && recipients === 0) return serverError('send announcement', failure);
  if (failure) {
    console.error('[admin] announcement stopped early', failure);
    return badRequest(
      `Only ${recipients} people were notified before an error. Sending again would notify them twice.`,
      500
    );
  }

  return NextResponse.json({ success: true, recipients });
}
