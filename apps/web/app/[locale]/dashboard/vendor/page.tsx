'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, DashboardShell, LinkGrid, RoleGate } from '@/components/dashboard';

export default function VendorDashboardPage() {
  const { t, locale } = useLocale();
  const links = [
    { href: `/${locale}/provider/payouts`, label: t('dash-work:vendor.links.payouts') },
    { href: `/${locale}/shop`, label: t('dash-work:vendor.links.shop') },
  ];

  return (
    <RoleGate role="vendor">
      <DashboardShell
        role="vendor"
        title={t('dash-work:vendor.title')}
        navItems={[
          { href: `/${locale}/dashboard/vendor`, label: t('dash-core:overview'), exact: true },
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
