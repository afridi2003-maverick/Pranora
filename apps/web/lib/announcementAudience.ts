import { getDashboardAccess, type DashboardKey, type RoleRow } from './dashboardRoles';

/** Who an announcement can be sent to, in the order the form shows them. */
export const AUDIENCE_ROLES = [
  'consumer',
  'doctor',
  'vendor',
  'provider',
  'shelter',
  'rescuer',
  'admin',
  'superadmin',
] as const satisfies readonly DashboardKey[];
export type AudienceRole = (typeof AUDIENCE_ROLES)[number];

/** The chosen roles, or null when the list is empty or holds something unknown. */
export function readAudience(value: unknown): AudienceRole[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const known = AUDIENCE_ROLES.filter((role) => value.includes(role));
  return known.length === new Set(value).size ? known : null;
}

/**
 * Many accounts with a work role are pet owners too, so "pet owner" means someone without one.
 */
export function isInAudience(
  audience: readonly AudienceRole[],
  roles: RoleRow[],
  providerTypes: string[]
): boolean {
  const { allowed } = getDashboardAccess(roles, providerTypes);
  const work = allowed.filter((role) => role !== 'consumer');
  const held: DashboardKey[] = work.length ? work : ['consumer'];
  return held.some((role) => (audience as readonly DashboardKey[]).includes(role));
}
