import React from 'react';
import { useLocale } from '@pranora/i18n';
import { StatGrid, type IconTone } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, type AppIconName } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi } from '../../lib/web-api';
import { ADMIN } from '../layout/account-menu';
import { Page } from '../payments/kit';
import { AdminTiles } from './AdminTiles';

type AdminStats = Partial<Record<string, number | null>>;

/** Work waiting for an admin. Each count matches the list its card opens. */
const QUEUES: { key: string; icon: AppIconName; page: string; tone: IconTone }[] = [
  { key: 'urgentRescues', icon: 'emergency', page: 'rescue-queue', tone: 'danger' },
  { key: 'pendingVerifications', icon: 'shield', page: 'verifications', tone: 'warning' },
  { key: 'openReports', icon: 'flag', page: 'moderation', tone: 'warning' },
  { key: 'refundRequests', icon: 'undo', page: 'refunds', tone: 'warning' },
  { key: 'pendingPayouts', icon: 'wallet', page: 'payouts', tone: 'warning' },
];

/** A total without a page has no list to open. */
const TOTALS: { key: string; icon: AppIconName; page?: string }[] = [
  { key: 'totalUsers', icon: 'users', page: 'users' },
  { key: 'newUsersToday', icon: 'user-plus', page: 'users' },
  { key: 'newUsersWeek', icon: 'user-plus', page: 'users' },
  { key: 'activeUsers', icon: 'trending', page: 'users' },
  { key: 'totalPets', icon: 'paw' },
  { key: 'totalBookings', icon: 'calendar-check' },
  { key: 'totalOrders', icon: 'package', page: 'orders' },
  { key: 'openRescues', icon: 'rescue', page: 'content?tab=rescue' },
  { key: 'adoptionListings', icon: 'heart', page: 'content?tab=adoption' },
];

/** The admin's Home: the waiting work, the totals, then every admin page. */
export function AdminHome() {
  const { t } = useLocale();
  const [stats, state] = useLiveData<AdminStats>((client) => webApi(client, '/api/admin/stats'), {
    empty: {},
    sample: {},
  });

  return (
    <Page title={t('dash-admin:title')} subtitle={t('dash-admin:subtitle')}>
      <LoadGate state={state}>
        <AppSection title={t('dash-admin:queues.title')}>
          <StatGrid
            stats={QUEUES.map(({ key, icon, page, tone }) => ({
              key,
              icon,
              label: t(`dash-admin:queues.${key}`),
              value: stats[key] ?? null,
              route: `/admin/${page}`,
              tone: stats[key] ? tone : 'default',
            }))}
          />
        </AppSection>
        <AppSection title={t('dash-admin:totals.title')}>
          <StatGrid
            stats={TOTALS.map(({ key, icon, page }) => ({
              key,
              icon,
              label: t(`dash-admin:totals.${key}`),
              value: stats[key] ?? null,
              route: page && `/admin/${page}`,
            }))}
          />
        </AppSection>
      </LoadGate>
      {/* Outside the numbers, so the pages open also when those fail */}
      <AppSection title={t('dash-core:menu.manage')}>
        <AdminTiles pages={ADMIN} />
      </AppSection>
    </Page>
  );
}
