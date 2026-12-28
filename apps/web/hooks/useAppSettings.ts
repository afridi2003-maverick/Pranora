'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_MAINTENANCE,
  type FeatureFlag,
  type FeatureFlags,
  type MaintenanceSetting,
} from '../lib/appSettings';

export interface AppSettings {
  maintenance_mode: MaintenanceSetting;
  feature_flags: FeatureFlags;
}

const DEFAULTS: AppSettings = {
  maintenance_mode: DEFAULT_MAINTENANCE,
  feature_flags: DEFAULT_FEATURE_FLAGS,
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

/** The switch that controls a page, if it has one. */
export function featureForPath(path: string): FeatureFlag | null {
  return FEATURE_PATHS.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? null;
}

/** False for a page whose switch is off, so links to it can be left out. */
export function isPageOpen(path: string, flags: FeatureFlags): boolean {
  const feature = featureForPath(path);
  return !feature || flags[feature];
}

/** The admin's maintenance and feature switches, read again whenever `refreshKey` changes. */
export function useAppSettings(refreshKey: string): AppSettings {
  const [settings, setSettings] = useState(DEFAULTS);

  useEffect(() => {
    let active = true;
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((body: AppSettings) => active && setSettings(body))
      .catch((err) => console.error('Could not read app settings', err));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return settings;
}
