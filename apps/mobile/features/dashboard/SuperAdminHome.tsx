import React from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppSection } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { USER_ROLES } from '../../lib/adminLists';
import { webApi } from '../../lib/web-api';
import { ADMIN, SUPER_ADMIN } from '../layout/account-menu';
import { Card, Page, Row, Txt } from '../payments/kit';
import { AdminTiles } from './AdminTiles';

interface Overview {
  users: number;
  users_restricted: number;
  users_by_role: Partial<Record<string, number>>;
  bookings: number;
  bookings_month: number;
  orders: number;
  orders_month: number;
  revenue: number;
  revenue_month: number;
  refunded: number;
}

/** The super admin's Home: their own pages, the admin work, then the whole platform in numbers. */
export function SuperAdminHome() {
  const { t, locale } = useLocale();
  const [data, state] = useLiveData<Overview | null>(
    (client) => webApi(client, '/api/superadmin/overview'),
    { empty: null, sample: null }
  );
  const label = (key: string) => t(`dash-admin:super.overview.${key}`);
  const money = (key: string, amount: number) => (
    <Row label={label(key)} value={formatCurrency(amount, locale)} />
  );
  const count = (key: string, amount: number) => (
    <Row label={label(key)} value={formatNumber(amount, locale)} />
  );

  return (
    <Page title={t('dash-admin:super.title')} subtitle={t('dash-admin:super.subtitle')}>
      <AdminTiles pages={SUPER_ADMIN} tone="violet" />
      <AppSection title={t('dash-admin:super.nav.work')}>
        <AdminTiles pages={ADMIN.filter(({ route }) => route !== '/admin/audit')} tone="amber" />
      </AppSection>
      <LoadGate state={state}>
        {data && (
          <>
            <AppSection title={label('money')}>
              <Card>
                {money('revenueMonth', data.revenue_month)}
                {money('revenue', data.revenue)}
                {money('refunded', data.refunded)}
                <Txt size={13} tone="textSecondary">
                  {label('moneyNote')}
                </Txt>
              </Card>
            </AppSection>
            <AppSection title={label('activity')}>
              <Card>
                {count('bookingsMonth', data.bookings_month)}
                {count('bookings', data.bookings)}
                {count('ordersMonth', data.orders_month)}
                {count('orders', data.orders)}
              </Card>
            </AppSection>
            <AppSection title={label('people')}>
              <Card>
                {count('users', data.users)}
                {count('restricted', data.users_restricted)}
                {USER_ROLES.filter((role) => role !== 'owner').map((role) => (
                  <Row
                    key={role}
                    label={t(`admin:users.role.${role}`)}
                    value={formatNumber(data.users_by_role[role] ?? 0, locale)}
                  />
                ))}
              </Card>
            </AppSection>
          </>
        )}
      </LoadGate>
    </Page>
  );
}
