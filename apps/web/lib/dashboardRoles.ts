/** The web addresses of the dashboards. Who may open which one is decided in @pranora/api. */

import type { DashboardKey } from '@pranora/api';

export {
  canOpenDashboard,
  canOpenWorkPage,
  getDashboardAccess,
  pickDashboard,
  pickWorkRole,
  readSigninRole,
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

/** Where someone without the role can apply for it. */
export const APPLY_PATH: Partial<Record<DashboardKey, string>> = {
  doctor: '/provider/onboarding',
  vendor: '/provider/onboarding',
  provider: '/provider/onboarding',
  shelter: '/shelter/onboarding',
  rescuer: '/onboarding/roles',
};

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

export function saveDashboardChoice(userId: string, key: DashboardKey): void {
  try {
    window.localStorage.setItem(choiceKey(userId), key);
  } catch {
    // Private browsing can refuse storage; the default dashboard still opens
  }
}
