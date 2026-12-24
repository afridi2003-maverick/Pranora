'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { DashboardShell } from './DashboardShell';
import { useConsumerMenu } from './menus';

/** Keeps the consumer menu beside every page it links to. Visitors get the page without it. */
export function ConsumerFrame({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  const { status } = useDashboardAccess();
  const menu = useConsumerMenu();

  if (status === 'signedOut') {
    return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>;
  }
  return (
    <DashboardShell role="consumer" title={t('dash-consumer:title')} hideTitle navItems={menu}>
      {children}
    </DashboardShell>
  );
}
