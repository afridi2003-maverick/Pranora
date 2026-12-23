'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, DashboardShell, LinkGrid, RoleGate } from '@/components/dashboard';

export default function SuperAdminPage() {
  const { t, locale } = useLocale();
  const links = [
    { href: `/${locale}/admin`, label: t('dash-admin:super.links.admin') },
    { href: `/${locale}/admin/settings`, label: t('dash-admin:super.links.settings') },
    { href: `/${locale}/admin/audit`, label: t('dash-admin:super.links.audit') },
  ];

  return (
    <RoleGate role="superadmin">
      <DashboardShell
        role="superadmin"
        title={t('dash-admin:super.title')}
        navItems={[
          { href: `/${locale}/superadmin`, label: t('dash-core:overview'), exact: true },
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
