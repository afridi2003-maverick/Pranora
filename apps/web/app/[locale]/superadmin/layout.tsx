'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate } from '@/components/dashboard';

const PAGES = ['admins', 'settings', 'app-release', 'audit'] as const;

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = useLocale();
  const home = `/${locale}/superadmin`;

  return (
    <RoleGate role="superadmin">
      <DashboardShell
        role="superadmin"
        title={t('dash-admin:super.title')}
        hideTitle
        wide
        navItems={[
          { href: home, label: t('dash-core:overview'), exact: true },
          ...PAGES.map((page) => ({
            href: `${home}/${page}`,
            label: t(`dash-admin:super.nav.${page}`),
          })),
          { href: `/${locale}/admin`, label: t('dash-admin:super.nav.admin') },
        ]}
      >
        {children}
      </DashboardShell>
    </RoleGate>
  );
}
