export interface MaintenanceSetting {
  enabled: boolean;
  message_bn: string;
  message_en: string;
}

export const DEFAULT_MAINTENANCE: MaintenanceSetting = {
  enabled: false,
  message_bn: 'রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পরে চেষ্টা করুন।',
  message_en: 'Maintenance in progress. Please check back soon.',
};

export const DEFAULT_FEATURE_FLAGS = {
  ai_vet: true,
  // Off until the AI account is paid: every minute costs money
  ai_call: false,
  shop: true,
  adoption: true,
  rescue: true,
  online_consult: true,
  // Off until someone receives the requests
  pet_taxi: false,
  training: true,
  sitting: true,
  new_registrations: true,
};

export type FeatureFlags = typeof DEFAULT_FEATURE_FLAGS;
export type FeatureFlag = keyof FeatureFlags;

/** A clean copy of a setting's value, or null when the key or value is not one we know. */
export function readSetting(key: string, value: unknown): MaintenanceSetting | FeatureFlags | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;

  if (key === 'maintenance_mode') {
    if (typeof v.enabled !== 'boolean') return null;
    const text = (raw: unknown, fallback: string) =>
      typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, 300) : fallback;
    return {
      enabled: v.enabled,
      message_bn: text(v.message_bn, DEFAULT_MAINTENANCE.message_bn),
      message_en: text(v.message_en, DEFAULT_MAINTENANCE.message_en),
    };
  }

  if (key === 'feature_flags') {
    const flags = { ...DEFAULT_FEATURE_FLAGS };
    for (const name of Object.keys(flags) as FeatureFlag[]) {
      if (v[name] === undefined) continue;
      if (typeof v[name] !== 'boolean') return null;
      flags[name] = v[name];
    }
    return flags;
  }

  return null;
}
