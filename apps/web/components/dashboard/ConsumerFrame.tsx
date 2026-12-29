'use client';

import React, { useEffect } from 'react';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import {
  pickDashboard,
  readDashboardChoice,
  saveDashboardChoice,
} from '../../lib/dashboardRoles';
import { DashboardShell } from './DashboardShell';
import { isOwnerServicePage, useConsumerMenu } from './menus';

/**
 * Whether this service page gets the pet owner's menu: for people whose current dashboard is the
 * pet owner's. Visitors, and people working from another dashboard, get the page without it.
 */
export function useIsOwnerFrame(path: string): boolean {
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const userId = user?.id;
  const isHome = path === '/dashboard/consumer';

  // The services then open with this menu, also for someone who has a work dashboard too
  useEffect(() => {
    if (isHome && userId) saveDashboardChoice(userId, 'consumer');
  }, [isHome, userId]);

  if (!isOwnerServicePage(path) || !userId || status === 'signedOut') return false;
  const choice = readDashboardChoice(userId);
  if (status === 'loading') return !choice || choice === 'consumer';
  return pickDashboard(access, choice) === 'consumer';
}

/** Keeps the consumer menu beside every page it links to. Visitors get the page without it. */
export function ConsumerFrame({
  pageHasMain,
  children,
}: {
  /** Set for pages that bring their own main element and margins. */
  pageHasMain?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  const { status } = useDashboardAccess();
  const menu = useConsumerMenu();

  if (status === 'signedOut') {
    return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>;
  }
  return (
    <DashboardShell
      role="consumer"
      title={t('dash-consumer:title')}
      hideTitle
      navItems={menu}
      pageHasMain={pageHasMain}
    >
      {children}
    </DashboardShell>
  );
}
