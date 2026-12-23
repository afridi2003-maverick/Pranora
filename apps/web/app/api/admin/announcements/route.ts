import { NextRequest, NextResponse } from 'next/server';
import { logAdminAudit, requireAdmin } from '../../../../lib/adminAuth';

export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  let body: {
    title_bn?: string;
    title_en?: string;
    body_bn?: string;
    body_en?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const titleBn = body.title_bn?.trim() || '';
  const titleEn = body.title_en?.trim() || '';
  const bodyBn = body.body_bn?.trim() || '';
  const bodyEn = body.body_en?.trim() || '';

  if ((!titleBn && !titleEn) || (!bodyBn && !bodyEn)) {
    return NextResponse.json(
      { error: 'Title and message body are required.' },
      { status: 400 }
    );
  }

  const { data: users, error: usersErr } = await ctx.supabaseAdmin
    .from('profiles')
    .select('id');

  if (usersErr) {
    return NextResponse.json({ error: usersErr.message }, { status: 500 });
  }

  const rows = (users || []).map((u: { id: string }) => ({
    user_id: u.id,
    title_bn: titleBn || titleEn,
    title_en: titleEn || titleBn,
    body_bn: bodyBn || bodyEn,
    body_en: bodyEn || bodyBn,
    channel: 'in_app',
    data: { type: 'announcement', sent_by: ctx.adminUser.id },
  }));

  if (rows.length > 0) {
    const { error: insertErr } = await ctx.supabaseAdmin.from('notifications').insert(rows);
    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }
  }

  await logAdminAudit(ctx, 'ANNOUNCEMENT_BROADCAST', 'notifications', null, null, {
    recipients: rows.length,
    title_en: titleEn || titleBn,
  });

  return NextResponse.json({ success: true, recipients: rows.length });
}
