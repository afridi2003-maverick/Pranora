import { NextResponse } from 'next/server';
import { getClientIp } from '../../../../lib/rate-limit';
import { requireAdmin } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get('status') || 'all').trim();
  const page = Math.max(1, Number(searchParams.get('page') || '1'));
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || '10')));

  const store = await getStore();
  let items = [...store.reports];
  if (status !== 'all') {
    items = items.filter((r) => r.status === status);
  }
  items.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const total = items.length;
  const offset = (page - 1) * limit;
  return NextResponse.json({
    reports: items.slice(offset, offset + limit),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    reportId?: string;
    action?: 'dismiss' | 'remove_content' | 'warn_user' | 'block_user' | 'in_review';
    notes?: string;
  };

  if (!body.reportId || !body.action) {
    return NextResponse.json(
      { error: 'reportId and action are required.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const report = store.reports.find((r) => r.id === body.reportId);
  if (!report) {
    return NextResponse.json({ error: 'Report not found.' }, { status: 404 });
  }

  const oldStatus = report.status;
  const now = new Date().toISOString();
  report.moderator_id = auth.ctx.user.sub;
  report.moderator_notes = body.notes?.trim() || report.moderator_notes;
  report.action_taken = body.action;
  report.updated_at = now;

  if (body.action === 'dismiss') {
    report.status = 'dismissed';
    report.resolved_at = now;
  } else if (body.action === 'in_review') {
    report.status = 'in_review';
  } else {
    report.status = 'resolved';
    report.resolved_at = now;
  }

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'MODERATE_REPORT',
    tableName: 'content_reports',
    recordId: report.id,
    oldData: { status: oldStatus },
    newData: {
      status: report.status,
      actionTaken: report.action_taken,
      notes: report.moderator_notes,
    },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, report });
}
