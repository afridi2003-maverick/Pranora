'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, DashboardShell, LinkGrid, RoleGate } from '@/components/dashboard';

export default function ConsumerDashboardPage() {
  const { t, locale } = useLocale();
  const links = [
    { href: `/${locale}/pets`, label: t('dash-consumer:links.pets') },
    { href: `/${locale}/bookings`, label: t('dash-consumer:links.bookings') },
    { href: `/${locale}/reminders`, label: t('dash-consumer:links.reminders') },
    { href: `/${locale}/vaccination`, label: t('dash-consumer:links.vaccination') },
    { href: `/${locale}/shop/orders`, label: t('dash-consumer:links.orders') },
    { href: `/${locale}/adoption/applications`, label: t('dash-consumer:links.adoption') },
    { href: `/${locale}/rescue/status`, label: t('dash-consumer:links.reports') },
  ];

  return (
    <RoleGate role="consumer">
      <DashboardShell
        role="consumer"
        title={t('dash-consumer:title')}
        navItems={[
          { href: `/${locale}/dashboard/consumer`, label: t('dash-core:overview'), exact: true },
          ...links,
        ]}
      >
        <DashboardSection title={t('dash-core:quickLinks')}>
          <LinkGrid items={links} />
        </DashboardSection>
      </DashboardShell>
    </RoleGate>
  );
}
