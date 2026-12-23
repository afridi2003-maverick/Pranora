import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/server-auth';
import { getStore } from '../../../../lib/server-store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const store = await getStore();
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60_000;
  const weekAgo = now - 7 * 24 * 60 * 60_000;

  const totalUsers = store.users.length;
  const newUsersToday = store.users.filter(
    (u) => new Date(u.createdAt).getTime() >= dayAgo
  ).length;
  const newUsersWeek = store.users.filter(
    (u) => new Date(u.createdAt).getTime() >= weekAgo
  ).length;
  const activeUsers = store.users.filter(
    (u) =>
      u.status === 'active' &&
      new Date(u.lastActiveAt || u.updatedAt || u.createdAt).getTime() >= weekAgo
  ).length;
  const blockedUsers = store.users.filter((u) => u.status !== 'active').length;
  const adminUsers = store.users.filter((u) => u.role === 'admin').length;

  const openReports = store.reports.filter(
    (r) => r.status === 'open' || r.status === 'in_review'
  ).length;
  const pendingContent = store.content.filter(
    (c) => c.status === 'pending' || c.status === 'submitted'
  ).length;

  return NextResponse.json({
    stats: {
      totalUsers,
      newUsersToday,
      newUsersWeek,
      activeUsers,
      blockedUsers,
      adminUsers,
      totalContent: store.content.length,
      pendingContent,
      openReports,
      announcementsCount: store.announcements.length,
      auditCount: store.auditLogs.length,
    },
    recentAuditLogs: store.auditLogs.slice(0, 8),
  });
}
