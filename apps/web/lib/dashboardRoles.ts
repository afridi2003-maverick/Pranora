/** The web addresses of the dashboards. Who may open which one is decided in @pranora/api. */

import type { DashboardAccess, DashboardKey } from '@pranora/api';

export {
  canOpenDashboard,
  canOpenWorkPage,
  canUseAssistant,
  getDashboardAccess,
  pickDashboard,
  pickWorkRole,
  rolesForWorkPage,
} from '@pranora/api';
export type {
  DashboardAccess,
  DashboardKey,
  DashboardRole,
  RoleRow,
  WorkRole,
} from '@pranora/api';

const PATHS: Record<DashboardKey, string> = {
  superadmin: '/superadmin',
  admin: '/admin',
  doctor: '/dashboard/doctor',
  vendor: '/dashboard/vendor',
  provider: '/provider/dashboard',
  shelter: '/shelter/dashboard',
  rescuer: '/dashboard/rescuer',
  consumer: '/dashboard/consumer',
};

/** The roles a person holds or waits for, and the others they can add. */
export const ROLES_PATH = '/onboarding/roles';

/** Where someone without the role can apply for it. */
export const APPLY_PATH: Partial<Record<DashboardKey, string>> = {
  doctor: '/provider/onboarding',
  vendor: '/provider/onboarding',
  provider: '/provider/onboarding',
  shelter: '/shelter/onboarding',
  rescuer: ROLES_PATH,
  consumer: ROLES_PATH,
};

/** The dashboards a person can change to. The super admin menu already contains the admin pages. */
export function switchableDashboards({ allowed }: DashboardAccess): DashboardKey[] {
  return allowed.filter((key) => key !== 'admin' || !allowed.includes('superadmin'));
}

export function dashboardHref(locale: string, key: DashboardKey): string {
  return `/${locale}${PATHS[key]}`;
}

const choiceKey = (userId: string) => `pranora-dashboard:${userId}`;

export function readDashboardChoice(userId: string): string | null {
  try {
    return window.localStorage.getItem(choiceKey(userId));
  } catch {
    return null;
  }
}

/** After a new sign in, the dashboard of the account's own role opens first again. */
export function forgetDashboardChoice(userId: string): void {
  try {
    window.localStorage.removeItem(choiceKey(userId));
  } catch {
    // Nothing was stored, so there is nothing to forget
  }
}

export function saveDashboardChoice(userId: string, key: DashboardKey): void {
  try {
    window.localStorage.setItem(choiceKey(userId), key);
  } catch {
    // Private browsing can refuse storage; the default dashboard still opens
  }
}
