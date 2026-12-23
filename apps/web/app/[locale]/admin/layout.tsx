'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate, useAdminMenu } from '@/components/dashboard';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  const { role, menu } = useAdminMenu();

  return (
    <RoleGate role="admin">
      <DashboardShell role={role} title={t('dash-admin:title')} hideTitle navItems={menu}>
        {children}
      </DashboardShell>
    </RoleGate>
  );
}
