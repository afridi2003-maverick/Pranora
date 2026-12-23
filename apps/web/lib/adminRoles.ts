/** The roles and account states the database accepts. */
export const USER_ROLES = [
  'owner',
  'rescuer',
  'shelter',
  'adoption_lister',
  'vet',
  'provider',
  'admin',
] as const;

export const ACCOUNT_STATUSES = ['active', 'suspended', 'blocked'] as const;
