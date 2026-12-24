'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate } from '@/components/dashboard';
import { VendorDashboard } from '@/features/dashboard-vendor';

export default function VendorDashboardPage() {
  const { t, locale } = useLocale();

  return (
    <RoleGate role="vendor">
      <DashboardShell
        role="vendor"
        title={t('dash-work:vendor.title')}
        navItems={[
          { href: `/${locale}/dashboard/vendor`, label: t('dash-core:overview'), exact: true },
          { href: `/${locale}/provider/payouts`, label: t('dash-work:vendor.links.payouts') },
          { href: `/${locale}/shop`, label: t('dash-work:vendor.links.shop') },
        ]}
      >
        <VendorDashboard />
      </DashboardShell>
    </RoleGate>
  );
}
