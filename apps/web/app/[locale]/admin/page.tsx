'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Button } from '@pranora/ui';
import { useSession } from '../../../hooks/useSession';

interface AdminStats {
  totalUsers: number | null;
  newUsersToday: number | null;
  newUsersWeek: number | null;
  activeUsers: number | null;
  totalPets: number | null;
  totalBookings: number | null;
  totalOrders: number | null;
  openRescues: number | null;
  pendingVerifications: number | null;
  adoptionListings: number | null;
}

export default function AdminDashboardPage() {
  const { t, locale, isBangla } = useLocale();
  const { authFetch } = useSession();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/stats');
      const data = await res.json();
      if (!res.ok) throw new Error();
      setStats(data);
    } catch {
      setError(t('common:load.failed'));
    } finally {
      setLoading(false);
    }
  }, [authFetch, t]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const cards = stats
    ? [
        { labelBn: 'মোট ব্যবহারকারী', labelEn: 'Total Users', value: stats.totalUsers, href: `/${locale}/admin/users` },
        { labelBn: 'আজকের নতুন ব্যবহারকারী', labelEn: 'New Today', value: stats.newUsersToday, href: `/${locale}/admin/users` },
        { labelBn: 'এই সপ্তাহের নতুন', labelEn: 'New This Week', value: stats.newUsersWeek, href: `/${locale}/admin/users` },
        { labelBn: 'সক্রিয় ব্যবহারকারী (৭ দিন)', labelEn: 'Active Users (7d)', value: stats.activeUsers, href: `/${locale}/admin/users` },
        { labelBn: 'মোট পোষা প্রাণী', labelEn: 'Registered Pets', value: stats.totalPets, href: `/${locale}/admin/content` },
        { labelBn: 'মোট বুকিং', labelEn: 'Total Bookings', value: stats.totalBookings, href: `/${locale}/admin/content` },
        { labelBn: 'মোট অর্ডার', labelEn: 'Shop Orders', value: stats.totalOrders, href: `/${locale}/admin/content` },
        { labelBn: 'চলমান উদ্ধার রিপোর্ট', labelEn: 'Open Rescues', value: stats.openRescues, href: `/${locale}/admin/rescue-queue` },
        { labelBn: 'অপেক্ষমাণ যাচাইকরণ', labelEn: 'Pending Verifications', value: stats.pendingVerifications, href: `/${locale}/admin/verifications` },
        { labelBn: 'দত্তক লিস্টিং', labelEn: 'Adoption Listings', value: stats.adoptionListings, href: `/${locale}/admin/content` },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'ব্যবহারকারী, সেবা কার্যক্রম ও প্ল্যাটফর্মের সার্বিক অবস্থা।'
              : 'Overview of users, platform activity, and pending actions.'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadStats} disabled={loading}>
          {isBangla ? 'রিফ্রেশ' : 'Refresh'}
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 rounded-[16px] border border-stroke-subtle bg-app-card animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <Card className="p-6 border border-red-500/30 bg-app-card text-center space-y-3">
          <p className="text-sm text-red-400">{error}</p>
          <Button variant="primary" size="sm" onClick={loadStats}>
            {isBangla ? 'আবার চেষ্টা করুন' : 'Retry'}
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {cards.map((c) => (
            <Link
              key={c.labelEn}
              href={c.href}
              className="rounded-[16px] border border-stroke-subtle bg-app-card hover:border-stroke-medium p-4 transition-colors space-y-1.5"
            >
              <p className="text-xs text-content-secondary">{isBangla ? c.labelBn : c.labelEn}</p>
              <p className="text-2xl font-bold text-content-primary">{c.value === null ? '—' : c.value.toLocaleString(isBangla ? 'bn-BD' : 'en-US')}</p>
            </Link>
          ))}
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Link href={`/${locale}/admin/users`}>
          <Card className="p-5 border border-stroke-subtle bg-app-card hover:border-accent/40 transition-colors space-y-1">
            <h2 className="text-base font-semibold text-content-primary">
              {isBangla ? 'ব্যবহারকারী ব্যবস্থাপনা' : 'User Management'}
            </h2>
            <p className="text-xs text-content-secondary">
              {isBangla ? 'খুঁজুন, ব্লক/সাসপেন্ড, রোল পরিবর্তন ও মুছুন।' : 'Search, block/suspend, change roles, or delete.'}
            </p>
          </Card>
        </Link>
        <Link href={`/${locale}/admin/announcements`}>
          <Card className="p-5 border border-stroke-subtle bg-app-card hover:border-accent/40 transition-colors space-y-1">
            <h2 className="text-base font-semibold text-content-primary">
              {isBangla ? 'ঘোষণা পাঠান' : 'Send Announcement'}
            </h2>
            <p className="text-xs text-content-secondary">
              {isBangla ? 'সব ব্যবহারকারীর কাছে একসাথে নোটিফিকেশন পাঠান।' : 'Broadcast in-app notifications to all users.'}
            </p>
          </Card>
        </Link>
        <Link href={`/${locale}/admin/settings`}>
          <Card className="p-5 border border-stroke-subtle bg-app-card hover:border-accent/40 transition-colors space-y-1">
            <h2 className="text-base font-semibold text-content-primary">
              {isBangla ? 'অ্যাপ সেটিংস' : 'App Settings'}
            </h2>
            <p className="text-xs text-content-secondary">
              {isBangla ? 'মেইনটেন্যান্স মোড ও ফিচার টগল নিয়ন্ত্রণ করুন।' : 'Control maintenance mode and feature toggles.'}
            </p>
          </Card>
        </Link>
      </div>
    </div>
  );
}
