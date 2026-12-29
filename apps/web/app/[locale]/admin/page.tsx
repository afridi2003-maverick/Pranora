'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import {
  CalendarCheck,
  Flag,
  Heart,
  LifeBuoy,
  Package,
  PawPrint,
  RotateCcw,
  ShieldCheck,
  Siren,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from '@pranora/ui';
import { DashboardSection, PageHeading, StatCard } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';

type AdminStats = Partial<Record<string, number | null>>;

/** Work waiting for an admin. Each count matches the list its card opens. */
const QUEUES = [
  { key: 'urgentRescues', icon: Siren, page: 'rescue-queue', tone: 'danger' },
  { key: 'pendingVerifications', icon: ShieldCheck, page: 'verifications', tone: 'warning' },
  { key: 'openReports', icon: Flag, page: 'moderation', tone: 'warning' },
  { key: 'waitingOrders', icon: Package, page: 'orders', tone: 'warning' },
  { key: 'refundRequests', icon: RotateCcw, page: 'refunds', tone: 'warning' },
  { key: 'pendingPayouts', icon: Wallet, page: 'payouts', tone: 'warning' },
] as const;

/** A total without a page has no list to open. */
const TOTALS = [
  { key: 'totalUsers', icon: Users, page: 'users' },
  { key: 'newUsersToday', icon: UserPlus, page: 'users' },
  { key: 'newUsersWeek', icon: UserPlus, page: 'users' },
  { key: 'activeUsers', icon: TrendingUp, page: 'users' },
  { key: 'totalPets', icon: PawPrint, page: null },
  { key: 'totalBookings', icon: CalendarCheck, page: null },
  { key: 'totalOrders', icon: Package, page: 'orders' },
  { key: 'openRescues', icon: LifeBuoy, page: 'content?tab=rescue' },
  { key: 'adoptionListings', icon: Heart, page: 'content?tab=adoption' },
] as const;

export default function AdminDashboardPage() {
  const { t, locale } = useLocale();
  const [stats, state] = useAdminApi<AdminStats>('/api/admin/stats', {});
  const href = (page: string) => `/${locale}/admin/${page}`;

  return (
    <>
      <PageHeading title={t('dash-admin:title')} text={t('dash-admin:subtitle')} />
      <LoadGate state={state}>
        <DashboardSection title={t('dash-admin:queues.title')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {QUEUES.map(({ key, icon, page, tone }) => (
              <StatCard
                key={key}
                label={t(`dash-admin:queues.${key}`)}
                value={stats[key] ?? null}
                icon={icon}
                href={href(page)}
                tone={stats[key] ? tone : 'default'}
              />
            ))}
          </div>
        </DashboardSection>
        <DashboardSection title={t('dash-admin:totals.title')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 [&>:last-child]:col-span-2 md:[&>:last-child]:col-span-1">
            {TOTALS.map(({ key, icon, page }) => (
              <StatCard
                key={key}
                label={t(`dash-admin:totals.${key}`)}
                value={stats[key] ?? null}
                icon={icon}
                href={page ? href(page) : undefined}
              />
            ))}
          </div>
        </DashboardSection>
      </LoadGate>
    </>
  );
}
