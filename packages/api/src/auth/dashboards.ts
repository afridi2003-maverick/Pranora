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

/** Most important first. */
const PRIORITY: DashboardKey[] = [
  'superadmin',
  'admin',
  'doctor',
  'vendor',
  'provider',
  'shelter',
  'rescuer',
  'consumer',
];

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

const PROVIDER_PAGE: DashboardKey[] = ['provider', 'doctor'];

/** Work pages outside /dashboard, and whose dashboards they belong to. */
const WORK_PAGES: Record<string, DashboardKey[]> = {
  '/provider/dashboard': PROVIDER_PAGE,
  '/provider/bookings': PROVIDER_PAGE,
  '/provider/schedule': PROVIDER_PAGE,
  '/provider/doctors': PROVIDER_PAGE,
  '/provider/clinic': PROVIDER_PAGE,
  '/provider/prescription': PROVIDER_PAGE,
  '/provider/payouts': [...PROVIDER_PAGE, 'vendor'],
  '/shelter/dashboard': ['shelter'],
  '/shelter/rescue-queue': ['shelter'],
};

/** The dashboards that lead to this work page, or null when the page has no such limit. */
export function rolesForWorkPage(path: string): DashboardKey[] | null {
  return WORK_PAGES[path] ?? null;
}

/** Work roles a person can choose at sign up, one or several. Every account is also a pet owner. */
export const SIGNUP_ROLES = ['doctor', 'rescuer', 'vendor', 'provider', 'shelter'] as const;
export type SignupRole = (typeof SIGNUP_ROLES)[number];

/** Roles offered at sign in. Choosing one only decides which dashboard opens first. */
export const SIGNIN_ROLES = ['consumer', ...SIGNUP_ROLES] as const;
export type SigninRole = (typeof SIGNIN_ROLES)[number];

/** Reads a role chosen at sign in from an address. Anything else, admin included, is ignored. */
export function readSigninRole(value: unknown): SigninRole | null {
  return SIGNIN_ROLES.find((role) => role === value) ?? null;
}

/**
 * Where to go after signing in. A chosen work role wins over the page the visitor came from.
 * A pet owner goes back to that page, unless it was a dashboard.
 */
export function signinPath(role: SigninRole | null, next: string | null, dashboard: string): string {
  if (role && (role !== 'consumer' || !next || /\/dashboard(\/|\?|$)/.test(next))) {
    return `${dashboard}?as=${role}`;
  }
  return next ?? dashboard;
}

/**
 * Where a new account sends the details of the roles chosen at sign up, or null for a pet owner.
 * Choosing gives no rights: each role opens only after an admin approves it.
 */
export function signupRolesPath(roles: readonly SignupRole[]): string | null {
  const chosen = SIGNUP_ROLES.filter((role) => roles.includes(role));
  if (chosen.length === 0) return null;
  if (chosen.length === 1 && chosen[0] === 'shelter') return '/shelter/onboarding';
  if (chosen.length === 1 && (chosen[0] === 'vendor' || chosen[0] === 'provider')) return '/provider/onboarding';
  return `/onboarding/roles?apply=${chosen.join(',')}`;
}

/** Reads the `apply` part of that address. Anything unknown is left out. */
export function readSignupRoles(apply: string | null | undefined): SignupRole[] {
  const asked = (apply ?? '').split(',');
  return SIGNUP_ROLES.filter((role) => asked.includes(role));
}
