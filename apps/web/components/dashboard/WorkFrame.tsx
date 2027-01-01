'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { useSession } from '../../hooks/useSession';
import {
  canOpenDashboard,
  pickWorkRole,
  readDashboardChoice,
  saveDashboardChoice,
  type WorkRole,
} from '../../lib/dashboardRoles';
import { BusinessPicker } from './BusinessPicker';
import { DashboardShell } from './DashboardShell';
import { isConsumerPage, useWorkMenu, workRolesForPage } from './menus';
import { RoleGate } from './RoleGate';

const WorkRoleContext = createContext<WorkRole | null>(null);

/** Whose menu is beside this page, or null when the page is shown without one. */
export const useWorkRole = () => useContext(WorkRoleContext);

const HOME = /^\/dashboard\/(doctor|vendor|rescuer)(\/|$)/;

/** The doctor, vendor or rescuer menu to show on this page, if the person has one with it. */
export function useWorkRoleFor(path: string): WorkRole | null {
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const own = HOME.exec(path)?.[1] as WorkRole | undefined;
  const isOpen = status === 'ready' && own !== undefined && canOpenDashboard(access, own);
  const userId = user?.id;

  // Pages shared by two dashboards then keep the menu of the one opened last
  useEffect(() => {
    if (isOpen && userId) saveDashboardChoice(userId, own!);
  }, [isOpen, userId, own]);

  if (own) return own;
  if (status !== 'ready' || !userId) return null;
  // Notifications and the account then keep the doctor's menu
  if (isConsumerPage(path) && !canOpenDashboard(access, 'consumer')) return 'doctor';
  return pickWorkRole(workRolesForPage(path), access, readDashboardChoice(userId));
}

/** Widths these pages have for people without the menu. */
const PLAIN_WIDTH: Record<string, string> = {
  '/shop': 'max-w-6xl',
  '/rescue/lost-found': 'max-w-6xl',
  '/rescue/report': 'max-w-3xl',
  '/rescue/assignments': 'max-w-4xl',
};

/**
 * Keeps the doctor, vendor or rescuer menu beside every page it links to. Visitors and people
 * with another role get the page without it.
 */
export function WorkFrame({
  path,
  role,
  children,
}: {
  path: string;
  role: WorkRole | null;
  children: React.ReactNode;
}) {
  if (role) {
    const framed = <FramedPage role={role}>{children}</FramedPage>;
    return HOME.test(path) ? <RoleGate role={role}>{framed}</RoleGate> : framed;
  }
  return (
    <main className={`mx-auto space-y-6 px-4 py-6 sm:px-6 ${PLAIN_WIDTH[path] ?? 'max-w-5xl'}`}>
      {children}
    </main>
  );
}

function FramedPage({ role, children }: { role: WorkRole; children: React.ReactNode }) {
  const { t } = useLocale();
  const menu = useWorkMenu(role);
  return (
    <WorkRoleContext.Provider value={role}>
      <DashboardShell role={role} title={t(`dash-work:${role}.title`)} hideTitle navItems={menu}>
        {role === 'rescuer' ? (
          children
        ) : (
          <BusinessPicker key={role} kind={role === 'vendor' ? 'shop' : 'clinic'}>
            {children}
          </BusinessPicker>
        )}
      </DashboardShell>
    </WorkRoleContext.Provider>
  );
}
