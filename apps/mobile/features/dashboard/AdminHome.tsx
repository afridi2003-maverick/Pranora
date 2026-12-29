import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppSection } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi } from '../../lib/web-api';
import { ADMIN } from '../layout/account-menu';
import { Card, Page, Row } from '../payments/kit';
import { AdminTiles } from './AdminTiles';

type AdminStats = Partial<Record<string, number | null>>;

/** Work waiting for an admin, and the page where it is done. */
const QUEUES: Record<string, string> = {
  '/admin/rescue-queue': 'urgentRescues',
  '/admin/verifications': 'pendingVerifications',
  '/admin/moderation': 'openReports',
  '/admin/refunds': 'refundRequests',
  '/admin/payouts': 'pendingPayouts',
};
const WORK = ADMIN.filter(({ route }) => QUEUES[route]);
const OTHER = ADMIN.filter(({ route }) => !QUEUES[route]);

const TOTALS = [
  'totalUsers',
  'newUsersToday',
  'newUsersWeek',
  'activeUsers',
  'totalPets',
  'totalBookings',
  'totalOrders',
  'openRescues',
  'adoptionListings',
] as const;

/** The admin's Home: the waiting work with its counts, the other pages, then the totals. */
export function AdminHome() {
  const { t, locale } = useLocale();
  const [stats, state] = useLiveData<AdminStats>((client) => webApi(client, '/api/admin/stats'), {
    empty: {},
    sample: {},
  });
  const badges = Object.fromEntries(
    Object.entries(QUEUES).map(([route, key]) => {
      const count = stats[key];
      return [route, count ? formatNumber(count, locale) : undefined];
    })
  );

  return (
    <Page title={t('dash-admin:title')} subtitle={t('dash-admin:subtitle')}>
      <AppSection title={t('dash-admin:queues.title')}>
        <AdminTiles pages={WORK} tone="amber" badges={badges} />
      </AppSection>
      <AppSection title={t('dash-core:menu.manage')}>
        <AdminTiles pages={OTHER} />
      </AppSection>
      <AppSection title={t('dash-admin:totals.title')}>
        <LoadGate state={state}>
          <Card>
            {TOTALS.map((key) => {
              const count = stats[key];
              return (
                <Row
                  key={key}
                  label={t(`dash-admin:totals.${key}`)}
                  // A number that could not be counted must not look like zero
                  value={count == null ? '—' : formatNumber(count, locale)}
                />
              );
            })}
          </Card>
        </LoadGate>
      </AppSection>
    </Page>
  );
}
