import { NextResponse } from 'next/server';
import { getClientIp } from '../../../../lib/rate-limit';
import { requireAdmin } from '../../../../lib/server-auth';
import { appendAuditLog, getStore, saveStore, toPublicUser, type AccountStatus } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const status = (searchParams.get('status') || 'all').trim();
  const role = (searchParams.get('role') || 'all').trim();
  const page = Math.max(1, Number(searchParams.get('page') || '1'));
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || '10')));

  const store = await getStore();
  let filtered = store.users.map(toPublicUser);

  if (status !== 'all') {
    filtered = filtered.filter((u) => u.status === status);
  }
  if (role !== 'all') {
    filtered = filtered.filter((u) => u.role === role || u.roles.includes(role));
  }
  if (search) {
    filtered = filtered.filter(
      (u) =>
        u.fullName.toLowerCase().includes(search) ||
        u.email.toLowerCase().includes(search) ||
        (u.phone && u.phone.toLowerCase().includes(search))
    );
  }

  filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit);

  return NextResponse.json({
    users: items,
    total,
    page,
    limit,
    totalPages,
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    userId?: string;
    status?: AccountStatus;
    reason?: string;
    role?: 'user' | 'admin';
  };

  if (!body.userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  const store = await getStore();
  const target = store.users.find((u) => u.id === body.userId);
  if (!target) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const oldSnapshot = {
    status: target.status,
    role: target.role,
    suspendedReason: target.suspendedReason,
  };

  if (body.status) {
    if (!['active', 'suspended', 'blocked'].includes(body.status)) {
      return NextResponse.json({ error: 'Invalid account status.' }, { status: 400 });
    }
    if (target.id === auth.ctx.user.sub && body.status !== 'active') {
      return NextResponse.json(
        { error: 'Admins cannot block or suspend their own account.' },
        { status: 400 }
      );
    }
    target.status = body.status;
    target.suspendedReason =
      body.status === 'active' ? null : body.reason?.trim() || null;
    target.blockedAt = body.status === 'active' ? null : new Date().toISOString();
  }

  if (body.role) {
    if (!['user', 'admin'].includes(body.role)) {
      return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
    }
    if (target.id === auth.ctx.user.sub && body.role !== 'admin') {
      return NextResponse.json(
        { error: 'Admins cannot revoke their own admin role.' },
        { status: 400 }
      );
    }
    target.role = body.role;
    target.extraRoles = target.extraRoles.filter((r) => r.role !== 'admin');
    if (body.role === 'admin') {
      target.extraRoles.push({ role: 'admin', status: 'verified' });
    }
  }

  target.updatedAt = new Date().toISOString();

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    actorPhone: auth.ctx.user.phone,
    action: 'UPDATE',
    tableName: 'profiles',
    recordId: target.id,
    oldData: oldSnapshot,
    newData: {
      status: target.status,
      role: target.role,
      suspendedReason: target.suspendedReason,
    },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, user: toPublicUser(target) });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as { userId?: string };
  const userId = searchParams.get('userId') || body.userId;

  if (!userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  if (userId === auth.ctx.user.sub) {
    return NextResponse.json(
      { error: 'Admins cannot delete their own active account.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const idx = store.users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const removed = store.users[idx]!;
  store.users.splice(idx, 1);

  appendAuditLog(store, {
    actorId: auth.ctx.user.sub,
    actorName: auth.ctx.user.fullName,
    actorPhone: auth.ctx.user.phone,
    action: 'DELETE',
    tableName: 'profiles',
    recordId: removed.id,
    oldData: { email: removed.email, fullName: removed.fullName, role: removed.role },
    ipAddress: getClientIp(req),
  });
  saveStore(store);

  return NextResponse.json({ success: true, deletedUserId: userId });
}
