/** Columns nobody needs to see to understand what an admin changed. */
const PRIVATE_KEY =
  /phone|whatsapp|address|email|location|(?:^|_)(?:lat|lng)$|account_details|token|otp|password|licen[cs]e|raw_response|card_|bank_|medical|diagnos|problem_note/i;

/** A copy of an audit entry's data with personal details hidden, at any depth. */
export function hidePersonalData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(hidePersonalData);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      inner !== null && PRIVATE_KEY.test(key) ? '•••' : hidePersonalData(inner),
    ])
  );
}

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
