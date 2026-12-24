'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate } from '@/components/dashboard';
import { RescuerDashboard } from '@/features/dashboard-rescuer';

export default function RescuerDashboardPage() {
  const { t, locale } = useLocale();

  return (
    <RoleGate role="rescuer">
      <DashboardShell
        role="rescuer"
        title={t('dash-work:rescuer.title')}
        navItems={[
          { href: `/${locale}/dashboard/rescuer`, label: t('dash-core:overview'), exact: true },
          { href: `/${locale}/rescue/lost-found`, label: t('dash-work:rescuer.links.lostFound') },
          { href: `/${locale}/rescue/report`, label: t('dash-work:rescuer.links.report') },
        ]}
      >
        <RescuerDashboard />
      </DashboardShell>
    </RoleGate>
  );
}
