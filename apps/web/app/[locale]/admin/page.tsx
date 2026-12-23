'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, PageHeading, StatCard } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';

type AdminStats = Partial<Record<string, number | null>>;

/** Work waiting for an admin. Each count matches the list its card opens. */
const QUEUES = [
  { key: 'urgentRescues', page: 'rescue-queue', tone: 'danger' },
  { key: 'pendingVerifications', page: 'verifications', tone: 'warning' },
  { key: 'openReports', page: 'moderation', tone: 'warning' },
  { key: 'refundRequests', page: 'refunds', tone: 'warning' },
  { key: 'pendingPayouts', page: 'payouts', tone: 'warning' },
] as const;

const TOTALS = [
  { key: 'totalUsers', page: 'users' },
  { key: 'newUsersToday', page: 'users' },
  { key: 'newUsersWeek', page: 'users' },
  { key: 'activeUsers', page: 'users' },
  { key: 'totalPets', page: 'content' },
  { key: 'totalBookings', page: 'content' },
  { key: 'totalOrders', page: 'content' },
  { key: 'openRescues', page: 'content' },
  { key: 'adoptionListings', page: 'content' },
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {QUEUES.map(({ key, page, tone }) => (
              <StatCard
                key={key}
                label={t(`dash-admin:queues.${key}`)}
                value={stats[key] ?? null}
                href={href(page)}
                tone={stats[key] ? tone : 'default'}
              />
            ))}
          </div>
        </DashboardSection>
        <DashboardSection title={t('dash-admin:totals.title')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {TOTALS.map(({ key, page }) => (
              <StatCard
                key={key}
                label={t(`dash-admin:totals.${key}`)}
                value={stats[key] ?? null}
                href={href(page)}
              />
            ))}
          </div>
        </DashboardSection>
      </LoadGate>
    </>
  );
}
