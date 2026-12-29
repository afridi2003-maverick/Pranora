/** The admin's switches, read from the website. Same names and starting values as apps/web/lib/appSettings.ts. */
export interface AppSettings {
  maintenance_mode: { enabled: boolean; message_bn: string; message_en: string };
  feature_flags: Record<FeatureFlag, boolean>;
}

export type FeatureFlag =
  | 'ai_vet'
  | 'shop'
  | 'adoption'
  | 'rescue'
  | 'online_consult'
  | 'pet_taxi'
  | 'training'
  | 'sitting'
  | 'new_registrations';

export const DEFAULT_SETTINGS: AppSettings = {
  maintenance_mode: { enabled: false, message_bn: '', message_en: '' },
  feature_flags: {
    ai_vet: true,
    shop: true,
    adoption: true,
    rescue: true,
    online_consult: true,
    // Off until someone receives the requests
    pet_taxi: false,
    training: true,
    sitting: true,
    new_registrations: true,
  },
};

const FEATURE_PATHS: [string, FeatureFlag][] = [
  ['/assistant', 'ai_vet'],
  ['/shop', 'shop'],
  ['/adoption', 'adoption'],
  ['/rescue', 'rescue'],
  ['/online-consult', 'online_consult'],
  ['/pet-taxi', 'pet_taxi'],
  ['/training', 'training'],
  ['/sitting', 'sitting'],
  ['/signup', 'new_registrations'],
];

/** False for a screen whose switch is off, so links to it can be left out. */
export function isScreenOpen(path: string, flags: AppSettings['feature_flags']): boolean {
  const feature = FEATURE_PATHS.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1];
  return !feature || flags[feature];
}

/** Screens that stay open during maintenance: getting help, signing in and signing out. */
export function isAlwaysOpen(path: string): boolean {
  return (
    ['/login', '/emergency', '/me', '/terms', '/privacy'].includes(path) ||
    path.startsWith('/admin')
  );
}

/** Takes only what is known and has the right type, so a wrong answer never closes the app. */
export function readSettings(body: unknown): AppSettings {
  const raw = (body ?? {}) as {
    maintenance_mode?: Record<string, unknown>;
    feature_flags?: Record<string, unknown>;
  };
  const flags = { ...DEFAULT_SETTINGS.feature_flags };
  for (const name of Object.keys(flags) as FeatureFlag[]) {
    const value = raw.feature_flags?.[name];
    if (typeof value === 'boolean') flags[name] = value;
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    maintenance_mode: {
      enabled: raw.maintenance_mode?.enabled === true,
      message_bn: text(raw.maintenance_mode?.message_bn),
      message_en: text(raw.maintenance_mode?.message_en),
    },
    feature_flags: flags,
  };
}
