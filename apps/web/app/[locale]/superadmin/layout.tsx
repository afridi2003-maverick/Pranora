'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate, useAdminMenu } from '@/components/dashboard';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  const { role, menu } = useAdminMenu();

  return (
    <RoleGate role="superadmin">
      <DashboardShell role={role} title={t('dash-admin:super.title')} hideTitle navItems={menu}>
        {children}
      </DashboardShell>
    </RoleGate>
  );
}
