/**
 * What the admin screens can choose from. Same as apps/web/lib/adminRoles.ts, adminAudit.ts and
 * announcementAudience.ts; tests/e2e/admin-lists.e2e.test.ts fails when they differ.
 */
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

export const ADMIN_ROLES = ['admin', 'superadmin'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const isAdminRole = (role: string): role is AdminRole =>
  (ADMIN_ROLES as readonly string[]).includes(role);

export const ACCOUNT_STATUSES = ['active', 'suspended', 'blocked'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Who an announcement can be sent to. */
export const AUDIENCE_ROLES = [
  'consumer',
  'doctor',
  'vendor',
  'provider',
  'shelter',
  'rescuer',
  'admin',
  'superadmin',
] as const;
export type AudienceRole = (typeof AUDIENCE_ROLES)[number];

export const AUDIT_ACTIONS = [
  'ADMIN_ROLE_GRANT',
  'ADMIN_ROLE_REMOVE',
  'ADMIN_SUSPEND',
  'ADMIN_RESTORE',
  'USER_STATUS_CHANGE',
  'USER_DELETE',
  'ROLE_GRANT',
  'ROLE_REVOKE',
  'CONTENT_APPROVE',
  'CONTENT_REJECT',
  'CONTENT_HIDE',
  'CONTENT_UNHIDE',
  'CONTENT_DELETE',
  'ORDER_APPROVE',
  'ORDER_REFUSE',
  'ANNOUNCEMENT_BROADCAST',
  'INSERT',
  'UPDATE',
  'DELETE',
] as const;

export const AUDIT_TABLES = [
  'user_roles',
  'profiles',
  'app_settings',
  'app_release_config',
  'providers',
  'provider_documents',
  'provider_payouts',
  'orders',
  'payments',
  'content_reports',
  'animal_reports',
  'rescue_cases',
  'adoption_listings',
  'adoption_applications',
  'reviews',
  'notifications',
] as const;
