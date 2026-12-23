import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getClientIp } from '../../../../lib/rate-limit';
import { requireAdmin } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const store = await getStore();
  return NextResponse.json({
    announcements: store.announcements,
    total: store.announcements.length,
  });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    titleBn?: string;
    titleEn?: string;
    bodyBn?: string;
    bodyEn?: string;
    audience?: string;
  };

  const titleEn = (body.titleEn || body.titleBn || '').trim();
  const titleBn = (body.titleBn || titleEn).trim();
  const bodyEn = (body.bodyEn || body.bodyBn || '').trim();
  const bodyBn = (body.bodyBn || bodyEn).trim();
  const audience = (body.audience || 'all').trim();

  if (!titleEn || !bodyEn) {
    return NextResponse.json(
      { error: 'Announcement title and body are required.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const matchingUsers = store.users.filter((u) => {
    if (u.status !== 'active') return false;
    if (audience === 'all') return true;
    return (
      u.role === audience ||
      u.extraRoles.some((r) => r.role === audience && r.status === 'verified')
    );
  });

  const item = {
    id: crypto.randomUUID(),
    titleBn,
    titleEn,
    bodyBn,
    bodyEn,
    audience,
    sentCount: matchingUsers.length,
    createdBy: auth.ctx.user.sub,
    createdByName: auth.ctx.user.fullName || 'Admin',
    createdAt: new Date().toISOString(),
  };

  store.announcements.unshift(item);
  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'BROADCAST_ANNOUNCEMENT',
    tableName: 'announcements',
    recordId: item.id,
    newData: { titleEn, audience, sentCount: item.sentCount },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, announcement: item }, { status: 201 });
}
