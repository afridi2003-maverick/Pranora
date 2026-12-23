/** The roles and account states the database accepts. */
export const USER_ROLES = [
  'owner',
  'rescuer',
  'shelter',
  'adoption_lister',
  'vet',
  'provider',
  'admin',
  'superadmin',
] as const;

/** These two are given and taken away only by a super admin. */
export const ADMIN_ROLES = ['admin', 'superadmin'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export function isAdminRole(role: unknown): role is AdminRole {
  return (ADMIN_ROLES as readonly unknown[]).includes(role);
}

export const ACCOUNT_STATUSES = ['active', 'suspended', 'blocked'] as const;
