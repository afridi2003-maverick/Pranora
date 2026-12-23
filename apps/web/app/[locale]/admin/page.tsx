'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Button, Chip } from '@pranora/ui';

interface DashboardStats {
  totalUsers: number;
  newUsersToday: number;
  newUsersWeek: number;
  activeUsers: number;
  blockedUsers: number;
  adminUsers: number;
  totalContent: number;
  pendingContent: number;
  openReports: number;
  announcementsCount: number;
  auditCount: number;
}

interface RecentAudit {
  id: number;
  actor_name: string | null;
  action: string;
  table_name: string;
  created_at: string;
}

export default function AdminDashboardPage() {
  const { locale, isBangla } = useLocale();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentLogs, setRecentLogs] = useState<RecentAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/dashboard', {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = (await resp.json()) as {
        stats?: DashboardStats;
        recentAuditLogs?: RecentAudit[];
        error?: string;
      };
      if (!resp.ok || !json.stats) {
        throw new Error(json.error || 'Failed to load dashboard metrics.');
      }
      setStats(json.stats);
      setRecentLogs(json.recentAuditLogs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 rounded-lg bg-app-elevated animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-app-card border border-stroke-subtle animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <Card className="p-6 text-center space-y-3 border border-red-200 dark:border-red-900">
        <p className="text-sm text-red-600 dark:text-red-400">{error || 'Unable to load stats.'}</p>
        <Button size="sm" variant="primary" onClick={() => void loadDashboard()}>
          {isBangla ? 'আবার চেষ্টা করুন' : 'Retry'}
        </Button>
      </Card>
    );
  }

  const statCards = [
    {
      label: isBangla ? 'মোট ব্যবহারকারী' : 'Total Users',
      value: stats.totalUsers,
      sub: isBangla ? `অ্যাডমিন: ${stats.adminUsers}` : `Admins: ${stats.adminUsers}`,
      icon: '👥',
      href: `/${locale}/admin/users`,
    },
    {
      label: isBangla ? 'নতুন (আজ / ৭ দিন)' : 'New (Today / 7d)',
      value: `${stats.newUsersToday} / ${stats.newUsersWeek}`,
      sub: isBangla ? 'সক্রিয় ব্যবহারকারী: ' + stats.activeUsers : `Active (7d): ${stats.activeUsers}`,
      icon: '📈',
      href: `/${locale}/admin/users`,
    },
    {
      label: isBangla ? 'কনটেন্ট ও অপেক্ষমান' : 'Content Items',
      value: stats.totalContent,
      sub: isBangla ? `অনুমোদনের অপেক্ষায়: ${stats.pendingContent}` : `Pending review: ${stats.pendingContent}`,
      icon: '🗂️',
      href: `/${locale}/admin/content`,
    },
    {
      label: isBangla ? 'খোলা রিপোর্ট' : 'Open Reports',
      value: stats.openReports,
      sub: isBangla ? `ব্লক/সাসপেন্ডেড: ${stats.blockedUsers}` : `Blocked users: ${stats.blockedUsers}`,
      icon: '🚩',
      href: `/${locale}/admin/moderation`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-content-primary">
            📊 {isBangla ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Overview'}
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary">
            {isBangla
              ? 'প্রাণোরা প্ল্যাটফর্মের ব্যবহারকারী, কনটেন্ট ও নিরাপত্তার সারসংক্ষেপ'
              : 'Live platform metrics, user activity, moderation, and security overview'}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => void loadDashboard()}>
          ↻ {isBangla ? 'রিফ্রেশ' : 'Refresh'}
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <Link key={card.label} href={card.href}>
            <Card className="p-5 bg-app-card border border-stroke-subtle hover:border-green-600/50 transition-colors h-full">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-content-secondary">{card.label}</span>
                <span className="text-xl">{card.icon}</span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-content-primary mt-2">
                {card.value}
              </div>
              <div className="text-xs text-content-secondary mt-1">{card.sub}</div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <Card className="p-5 bg-app-card border border-stroke-subtle space-y-3">
        <h2 className="text-sm font-bold text-content-primary">
          ⚡ {isBangla ? 'দ্রুত অ্যাকশন' : 'Quick Actions'}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Link href={`/${locale}/admin/users`}>
            <Button size="sm" variant="primary">👥 {isBangla ? 'ইউজার ম্যানেজমেন্ট' : 'Manage Users'}</Button>
          </Link>
          <Link href={`/${locale}/admin/content`}>
            <Button size="sm" variant="secondary">🗂️ {isBangla ? 'কনটেন্ট ম্যানেজমেন্ট' : 'Manage Content'}</Button>
          </Link>
          <Link href={`/${locale}/admin/announcements`}>
            <Button size="sm" variant="secondary">📢 {isBangla ? 'ঘোষণা পাঠান' : 'Send Announcement'}</Button>
          </Link>
          <Link href={`/${locale}/admin/settings`}>
            <Button size="sm" variant="secondary">⚙️ {isBangla ? 'অ্যাপ সেটিংস' : 'App Settings'}</Button>
          </Link>
        </div>
      </Card>

      {/* Recent Audit Activity */}
      <Card className="p-5 bg-app-card border border-stroke-subtle space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-content-primary">
            📝 {isBangla ? 'সাম্প্রতিক কার্যক্রম' : 'Recent Activity Log'}
          </h2>
          <Link
            href={`/${locale}/admin/audit`}
            className="text-xs font-semibold text-green-700 dark:text-lime-400 hover:underline"
          >
            {isBangla ? 'সব দেখুন →' : 'View all →'}
          </Link>
        </div>

        {recentLogs.length === 0 ? (
          <p className="text-xs text-content-secondary">
            {isBangla ? 'এখনও কোনো অডিট লগ নেই।' : 'No recent activity logged yet.'}
          </p>
        ) : (
          <div className="divide-y divide-stroke-subtle">
            {recentLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Chip variant="neutral" size="sm">
                    {log.action}
                  </Chip>
                  <span className="font-mono text-content-secondary">{log.table_name}</span>
                  <span className="truncate text-content-primary">
                    {log.actor_name || 'System'}
                  </span>
                </div>
                <span className="text-content-secondary shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
