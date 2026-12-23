'use client';

import React from 'react';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { DashboardSection, PageHeading, StatCard } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';
import { USER_ROLES } from '@/lib/adminRoles';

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

export default function SuperAdminPage() {
  const { t, locale } = useLocale();
  const [data, state] = useAdminApi<Overview | null>('/api/superadmin/overview', null);
  const label = (key: string) => t(`dash-admin:super.overview.${key}`);

  return (
    <>
      <PageHeading title={t('dash-admin:super.title')} text={t('dash-admin:super.subtitle')} />
      <LoadGate state={state}>
        {data && (
          <>
            <DashboardSection title={label('money')}>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label={label('revenueMonth')} value={formatCurrency(data.revenue_month, locale)} />
                <StatCard label={label('revenue')} value={formatCurrency(data.revenue, locale)} />
                <StatCard label={label('refunded')} value={formatCurrency(data.refunded, locale)} />
              </div>
              <p className="text-sm text-content-secondary">{label('moneyNote')}</p>
            </DashboardSection>
            <DashboardSection title={label('activity')}>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label={label('bookingsMonth')} value={data.bookings_month} />
                <StatCard label={label('bookings')} value={data.bookings} />
                <StatCard label={label('ordersMonth')} value={data.orders_month} />
                <StatCard label={label('orders')} value={data.orders} />
              </div>
            </DashboardSection>
            <DashboardSection title={label('people')}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <StatCard label={label('users')} value={data.users} href={`/${locale}/admin/users`} />
                <StatCard label={label('restricted')} value={data.users_restricted} />
                {USER_ROLES.filter((role) => role !== 'owner').map((role) => (
                  <StatCard
                    key={role}
                    label={t(`admin:users.role.${role}`)}
                    value={data.users_by_role[role] ?? 0}
                    href={
                      role === 'admin' || role === 'superadmin'
                        ? `/${locale}/superadmin/admins`
                        : undefined
                    }
                  />
                ))}
              </div>
            </DashboardSection>
          </>
        )}
      </LoadGate>
    </>
  );
}
