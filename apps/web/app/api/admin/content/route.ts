import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getClientIp } from '../../../../lib/rate-limit';
import { requireAdmin } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore, type StoredContentItem } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const type = (searchParams.get('type') || 'all').trim();
  const status = (searchParams.get('status') || 'all').trim();
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const page = Math.max(1, Number(searchParams.get('page') || '1'));
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || '10')));

  const store = await getStore();
  let items = [...store.content];

  if (type !== 'all') {
    items = items.filter((item) => item.type === type);
  }
  if (status !== 'all') {
    items = items.filter((item) => item.status === status);
  }
  if (search) {
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(search) ||
        item.subtitle.toLowerCase().includes(search) ||
        item.ownerName.toLowerCase().includes(search)
    );
  }

  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  return NextResponse.json({
    items: items.slice(offset, offset + limit),
    total,
    page,
    limit,
    totalPages,
  });
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as Partial<StoredContentItem>;
  if (!body.type || !body.title?.trim()) {
    return NextResponse.json({ error: 'type and title are required.' }, { status: 400 });
  }

  const store = await getStore();
  const now = new Date().toISOString();
  const created: StoredContentItem = {
    id: crypto.randomUUID(),
    type: body.type,
    title: body.title.trim(),
    subtitle: body.subtitle?.trim() || '',
    status: body.status?.trim() || 'pending',
    ownerName: body.ownerName?.trim() || auth.ctx.user.fullName || 'Admin',
    price: typeof body.price === 'number' ? body.price : undefined,
    location: body.location?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  store.content.unshift(created);
  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'INSERT',
    tableName: created.type,
    recordId: created.id,
    newData: { title: created.title, status: created.status },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, item: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    title?: string;
    subtitle?: string;
    status?: string;
    location?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: 'id is required.' }, { status: 400 });
  }

  const store = await getStore();
  const item = store.content.find((c) => c.id === body.id);
  if (!item) {
    return NextResponse.json({ error: 'Content item not found.' }, { status: 404 });
  }

  const oldData = { title: item.title, subtitle: item.subtitle, status: item.status };
  if (typeof body.title === 'string' && body.title.trim()) item.title = body.title.trim();
  if (typeof body.subtitle === 'string') item.subtitle = body.subtitle.trim();
  if (typeof body.status === 'string' && body.status.trim()) item.status = body.status.trim();
  if (typeof body.location === 'string') item.location = body.location.trim();
  item.updatedAt = new Date().toISOString();

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'UPDATE',
    tableName: item.type,
    recordId: item.id,
    oldData,
    newData: { title: item.title, subtitle: item.subtitle, status: item.status },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, item });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  const id = searchParams.get('id') || body.id;

  if (!id) {
    return NextResponse.json({ error: 'id is required.' }, { status: 400 });
  }

  const store = await getStore();
  const idx = store.content.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: 'Content item not found.' }, { status: 404 });
  }

  const removed = store.content[idx]!;
  store.content.splice(idx, 1);

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    action: 'DELETE',
    tableName: removed.type,
    recordId: removed.id,
    oldData: { title: removed.title, status: removed.status },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, deletedId: id });
}
