/** Which dashboards a person can open, worked out from their roles in the database. */

export type DashboardRole = 'consumer' | 'rescuer' | 'doctor' | 'vendor' | 'admin' | 'superadmin';

/** The dashboards that keep their menu beside pages other people can open too. */
export type WorkRole = 'doctor' | 'vendor' | 'rescuer';

/** Dashboards that already had their own page before the shared ones. */
export type DashboardKey = DashboardRole | 'provider' | 'shelter';

export interface RoleRow {
  role: string;
  status: string;
}

export interface DashboardAccess {
  /** Most important first; the first one opens by default. Always contains 'consumer'. */
  allowed: DashboardKey[];
  pending: DashboardKey[];
  rejected: DashboardKey[];
}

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

const PRIORITY = Object.keys(PATHS) as DashboardKey[];

const DOCTOR_TYPES = ['vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet'];

function dashboardForProviderType(type: string): DashboardKey {
  if (DOCTOR_TYPES.includes(type)) return 'doctor';
  return type === 'pet_shop' ? 'vendor' : 'provider';
}

function dashboardsForRole(role: string, providerTypes: string[]): DashboardKey[] {
  switch (role) {
    case 'vet':
      return ['doctor'];
    case 'rescuer':
    case 'shelter':
    case 'admin':
      return [role];
    case 'superadmin':
      return ['superadmin', 'admin'];
    case 'provider':
      return providerTypes.length ? providerTypes.map(dashboardForProviderType) : ['provider'];
    default:
      return [];
  }
}

export function getDashboardAccess(roles: RoleRow[], providerTypes: string[]): DashboardAccess {
  const withStatus = (statuses: string[]) => {
    const found = new Set(
      roles
        .filter((r) => statuses.includes(r.status))
        .flatMap((r) => dashboardsForRole(r.role, providerTypes))
    );
    return PRIORITY.filter((key) => found.has(key));
  };

  const verified = withStatus(['verified']);
  const notYet = (key: DashboardKey) => !verified.includes(key);
  return {
    allowed: [...verified, 'consumer'],
    pending: withStatus(['draft', 'pending']).filter(notYet),
    rejected: withStatus(['rejected', 'suspended']).filter(notYet),
  };
}

export function canOpenDashboard(access: DashboardAccess, role: DashboardKey): boolean {
  return access.allowed.includes(role);
}

const PROVIDER_PAGE: DashboardKey[] = ['provider', 'doctor'];

/** Work pages outside /dashboard, and whose dashboards they belong to. */
const WORK_PAGES: Record<string, DashboardKey[]> = {
  '/provider/dashboard': PROVIDER_PAGE,
  '/provider/bookings': PROVIDER_PAGE,
  '/provider/schedule': PROVIDER_PAGE,
  '/provider/prescription': PROVIDER_PAGE,
  '/provider/payouts': [...PROVIDER_PAGE, 'vendor'],
  '/shelter/dashboard': ['shelter'],
  '/shelter/rescue-queue': ['shelter'],
};

/** The dashboards that lead to this work page, or null when the page has no such limit. */
export function rolesForWorkPage(path: string): DashboardKey[] | null {
  return WORK_PAGES[path] ?? null;
}

/** New clinics and shelters may look around and set things up while their papers are checked. */
export function canOpenWorkPage(access: DashboardAccess, roles: readonly DashboardKey[]): boolean {
  return roles.some((key) => access.allowed.includes(key) || access.pending.includes(key));
}

/** The dashboard to open: the last one chosen while it is still allowed, otherwise the first. */
export function pickDashboard(access: DashboardAccess, lastChoice: string | null): DashboardKey {
  return access.allowed.find((key) => key === lastChoice) ?? access.allowed[0] ?? 'consumer';
}

/** Whose menu to show on a page: the last dashboard opened, otherwise any the person holds. */
export function pickWorkRole(
  candidates: WorkRole[],
  access: DashboardAccess,
  lastChoice: string | null
): WorkRole | null {
  const held = candidates.filter((role) => canOpenDashboard(access, role));
  return held.find((role) => role === lastChoice) ?? held[0] ?? null;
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

export function saveDashboardChoice(userId: string, key: DashboardKey): void {
  try {
    window.localStorage.setItem(choiceKey(userId), key);
  } catch {
    // Private browsing can refuse storage; the default dashboard still opens
  }
}
