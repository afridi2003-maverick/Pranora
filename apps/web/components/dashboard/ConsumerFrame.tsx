'use client';

import React, { useEffect } from 'react';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import {
  canOpenDashboard,
  pickDashboard,
  readDashboardChoice,
  saveDashboardChoice,
  type WorkRole,
} from '../../lib/dashboardRoles';
import { DashboardShell } from './DashboardShell';
import {
  isOwnerServicePage,
  isSharedPage,
  useAdminMenu,
  useConsumerMenu,
  useWorkMenu,
} from './menus';
import { DashboardLoading } from './RoleGate';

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
  return canOpenDashboard(access, 'consumer') && pickDashboard(access, choice) === 'consumer';
}

/** The pages outside the admin area that the admin menu links to. */
const ADMIN_LINKS = ['/rescue/report', '/rescue/lost-found'];

/** Whether an admin working as one opened such a page, which then keeps the admin menu. */
export function useIsAdminFrame(path: string): boolean {
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  if (!ADMIN_LINKS.includes(path) || status !== 'ready' || !user) return false;
  const current = pickDashboard(access, readDashboardChoice(user.id));
  return current === 'admin' || current === 'superadmin';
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

/**
 * The frame for a pet owner's pages and the ones everybody has, such as the notifications. People
 * who are no pet owner get the menu of their own dashboard, never the pet owner's.
 */
export function MemberFrame({ path, children }: { path: string; children: React.ReactNode }) {
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const choice = user ? readDashboardChoice(user.id) : null;

  if (status === 'loading' && choice !== 'consumer') return <DashboardLoading />;
  const isOwner = canOpenDashboard(access, 'consumer');
  const current = pickDashboard(access, choice);
  if (status !== 'ready' || (isOwner && (!isSharedPage(path) || current === 'consumer'))) {
    return <ConsumerFrame>{children}</ConsumerFrame>;
  }
  // The page says itself that this role is needed, in its own main area
  if (path === '/dashboard/consumer') return <>{children}</>;

  if (current === 'admin' || current === 'superadmin') return <AdminFrame>{children}</AdminFrame>;
  if (current === 'doctor' || current === 'vendor' || current === 'rescuer') {
    return <WorkMenuFrame role={current}>{children}</WorkMenuFrame>;
  }
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>;
}

export function AdminFrame({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  const { role, menu } = useAdminMenu();
  return (
    <DashboardShell role={role} title={t('dash-admin:title')} hideTitle navItems={menu}>
      {children}
    </DashboardShell>
  );
}

function WorkMenuFrame({ role, children }: { role: WorkRole; children: React.ReactNode }) {
  const { t } = useLocale();
  const menu = useWorkMenu(role);
  return (
    <DashboardShell role={role} title={t(`dash-work:${role}.title`)} hideTitle navItems={menu}>
      {children}
    </DashboardShell>
  );
}
