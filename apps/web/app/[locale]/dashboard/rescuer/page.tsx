'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, DashboardShell, LinkGrid, RoleGate } from '@/components/dashboard';

export default function RescuerDashboardPage() {
  const { t, locale } = useLocale();
  const links = [
    { href: `/${locale}/rescue/assignments`, label: t('dash-work:rescuer.links.assignments') },
    { href: `/${locale}/rescue/lost-found`, label: t('dash-work:rescuer.links.lostFound') },
    { href: `/${locale}/rescue/report`, label: t('dash-work:rescuer.links.report') },
  ];

  return (
    <RoleGate role="rescuer">
      <DashboardShell
        role="rescuer"
        title={t('dash-work:rescuer.title')}
        navItems={[
          { href: `/${locale}/dashboard/rescuer`, label: t('dash-core:overview'), exact: true },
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
