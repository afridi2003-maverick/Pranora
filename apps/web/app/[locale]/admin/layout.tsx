'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate } from '@/components/dashboard';

const PAGES = [
  'users',
  'content',
  'moderation',
  'verifications',
  'rescue-queue',
  'payouts',
  'refunds',
  'announcements',
  'audit',
] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = useLocale();
  const home = `/${locale}/admin`;

  return (
    <RoleGate role="admin">
      <DashboardShell
        role="admin"
        title={t('dash-admin:title')}
        hideTitle
        wide
        navItems={[
          { href: home, label: t('dash-core:overview'), exact: true },
          ...PAGES.map((page) => ({
            href: `${home}/${page}`,
            label: t(`dash-admin:nav.${page}`),
          })),
        ]}
      >
        {children}
      </DashboardShell>
    </RoleGate>
  );
}
