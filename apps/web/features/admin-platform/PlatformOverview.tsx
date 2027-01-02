'use client';

import React from 'react';
import Link from 'next/link';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import {
  CalendarCheck,
  Lock,
  Package,
  RotateCcw,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from '@pranora/ui';
import { DashboardSection, IconTile, PageHeading, StatCard } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useAdminApi } from '@/hooks/useAdminApi';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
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

/** The whole platform at a glance, for admins and super admins. */
export function PlatformOverview() {
  const { t, locale } = useLocale();
  const isSuper = useDashboardAccess().access.allowed.includes('superadmin');
  const [data, state] = useAdminApi<Overview | null>('/api/superadmin/overview', null);
  const label = (key: string) => t(`dash-admin:super.overview.${key}`);

  return (
    <>
      <PageHeading
        title={t(isSuper ? 'dash-admin:super.title' : 'dash-admin:title')}
        text={t(isSuper ? 'dash-admin:super.subtitle' : 'dash-admin:super.adminSubtitle')}
      />
      <LoadGate state={state}>
        {data && (
          <>
            <DashboardSection title={label('money')}>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  label={label('revenueMonth')}
                  value={formatCurrency(data.revenue_month, locale)}
                  icon={TrendingUp}
                />
                <StatCard
                  label={label('revenue')}
                  value={formatCurrency(data.revenue, locale)}
                  icon={Wallet}
                />
                <StatCard
                  label={label('refunded')}
                  value={formatCurrency(data.refunded, locale)}
                  icon={RotateCcw}
                />
              </div>
              <p className="text-sm text-content-secondary">{label('moneyNote')}</p>
            </DashboardSection>
            <DashboardSection title={label('activity')}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Activity
                  icon={CalendarCheck}
                  month={{ label: label('bookingsMonth'), value: data.bookings_month }}
                  all={{ label: label('bookings'), value: data.bookings }}
                />
                <Activity
                  icon={Package}
                  month={{ label: label('ordersMonth'), value: data.orders_month }}
                  all={{ label: label('orders'), value: data.orders }}
                />
              </div>
            </DashboardSection>
            <DashboardSection title={label('people')}>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard
                    label={label('users')}
                    value={data.users}
                    icon={Users}
                    href={`/${locale}/admin/users`}
                  />
                  <StatCard
                    label={label('restricted')}
                    value={data.users_restricted}
                    icon={Lock}
                    tone={data.users_restricted > 0 ? 'warning' : 'default'}
                  />
                </div>
                <RoleBars counts={data.users_by_role} canManageAdmins={isSuper} />
              </div>
            </DashboardSection>
          </>
        )}
      </LoadGate>
    </>
  );
}

interface Count {
  label: string;
  value: number;
}

/** This month in large, everything so far beside it. */
function Activity({ icon, month, all }: { icon: LucideIcon; month: Count; all: Count }) {
  const { locale } = useLocale();
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1">
      <IconTile Icon={icon} />
      <dl className="grid min-w-0 flex-1 grid-cols-2 gap-4">
        {[month, all].map((count, index) => (
          <div key={count.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-content-secondary">{count.label}</dt>
            <dd
              className={`text-2xl font-bold tabular-nums ${index === 0 ? 'text-content-primary' : 'text-content-secondary'}`}
            >
              {formatNumber(count.value, locale)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** How many people hold each role. Every bar is measured against the largest one. */
function RoleBars({
  counts,
  canManageAdmins,
}: {
  counts: Overview['users_by_role'];
  canManageAdmins: boolean;
}) {
  const { t, locale } = useLocale();
  const roles = USER_ROLES.filter((role) => role !== 'owner').map((role) => ({
    role,
    count: counts[role] ?? 0,
  }));
  const largest = Math.max(1, ...roles.map(({ count }) => count));

  return (
    <ul className="space-y-1 rounded-2xl border border-stroke-subtle bg-app-card p-4 shadow-1">
      {roles.map(({ role, count }) => {
        const row = (
          <>
            <span className="w-28 shrink-0 text-sm text-content-primary sm:w-36">
              {t(`admin:users.role.${role}`)}
            </span>
            <span aria-hidden="true" className="h-2 flex-1">
              <span
                className="block h-full rounded-r bg-accent"
                style={{ width: `${(count / largest) * 100}%` }}
              />
            </span>
            <span className="w-10 shrink-0 text-right text-base font-semibold tabular-nums text-content-primary">
              {formatNumber(count, locale)}
            </span>
          </>
        );
        return (
          <li key={role}>
            {canManageAdmins && (role === 'admin' || role === 'superadmin') ? (
              <Link
                href={`/${locale}/superadmin/admins`}
                className="-mx-2 flex min-h-[48px] items-center gap-3 rounded-xl px-2 transition-colors hover:bg-app-elevated"
              >
                {row}
              </Link>
            ) : (
              <div className="flex min-h-[40px] items-center gap-3">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
