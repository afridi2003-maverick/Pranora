'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import type { Locale } from '@pranora/types';
import { DEFAULT_LOCALE, isValidLocale } from './locale';
import {
  type LocaleStorageAdapter,
  WebStorageAdapter,
  MemoryStorageAdapter,
} from './persistence';

// Import all bn/en locale namespaces so Web & Mobile work zero-config
import bnAdmin from '../locales/bn/admin.json';
import bnAdoption from '../locales/bn/adoption.json';
import bnAi from '../locales/bn/ai.json';
import bnAuth from '../locales/bn/auth.json';
import bnBooking from '../locales/bn/booking.json';
import bnCalls from '../locales/bn/calls.json';
import bnCommon from '../locales/bn/common.json';
import bnDashAdmin from '../locales/bn/dash-admin.json';
import bnDashConsumer from '../locales/bn/dash-consumer.json';
import bnDashCore from '../locales/bn/dash-core.json';
import bnDashWork from '../locales/bn/dash-work.json';
import bnHealth from '../locales/bn/health.json';
import bnLegal from '../locales/bn/legal.json';
import bnMap from '../locales/bn/map.json';
import bnNotifications from '../locales/bn/notifications.json';
import bnPets from '../locales/bn/pets.json';
import bnProvider from '../locales/bn/provider.json';
import bnRescue from '../locales/bn/rescue.json';
import bnReviews from '../locales/bn/reviews.json';
import bnServices from '../locales/bn/services.json';
import bnShelter from '../locales/bn/shelter.json';
import bnSitting from '../locales/bn/sitting.json';
import bnTips from '../locales/bn/tips.json';
import bnTraining from '../locales/bn/training.json';

import enAdmin from '../locales/en/admin.json';
import enAdoption from '../locales/en/adoption.json';
import enAi from '../locales/en/ai.json';
import enAuth from '../locales/en/auth.json';
import enBooking from '../locales/en/booking.json';
import enCalls from '../locales/en/calls.json';
import enCommon from '../locales/en/common.json';
import enDashAdmin from '../locales/en/dash-admin.json';
import enDashConsumer from '../locales/en/dash-consumer.json';
import enDashCore from '../locales/en/dash-core.json';
import enDashWork from '../locales/en/dash-work.json';
import enHealth from '../locales/en/health.json';
import enLegal from '../locales/en/legal.json';
import enMap from '../locales/en/map.json';
import enNotifications from '../locales/en/notifications.json';
import enPets from '../locales/en/pets.json';
import enProvider from '../locales/en/provider.json';
import enRescue from '../locales/en/rescue.json';
import enReviews from '../locales/en/reviews.json';
import enServices from '../locales/en/services.json';
import enShelter from '../locales/en/shelter.json';
import enSitting from '../locales/en/sitting.json';
import enTips from '../locales/en/tips.json';
import enTraining from '../locales/en/training.json';

export interface LocaleContextType {
  locale: Locale;
  setLocale: (newLocale: Locale) => Promise<void>;
  toggleLocale: () => Promise<void>;
  isBangla: boolean;
  isEnglish: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextType | null>(null);

export interface LocaleProviderProps {
  initialLocale?: Locale;
  storageAdapter?: LocaleStorageAdapter;
  onLocaleChange?: (newLocale: Locale) => void;
  messages?: Partial<Record<Locale, Record<string, unknown>>>;
  children: React.ReactNode;
}

const defaultDict: Record<Locale, Record<string, Record<string, unknown>>> = {
  bn: {
    admin: bnAdmin,
    adoption: bnAdoption,
    ai: bnAi,
    auth: bnAuth,
    booking: bnBooking,
    calls: bnCalls,
    common: bnCommon,
    'dash-admin': bnDashAdmin,
    'dash-consumer': bnDashConsumer,
    'dash-core': bnDashCore,
    'dash-work': bnDashWork,
    health: bnHealth,
    legal: bnLegal,
    map: bnMap,
    notifications: bnNotifications,
    pets: bnPets,
    provider: bnProvider,
    rescue: bnRescue,
    reviews: bnReviews,
    services: bnServices,
    shelter: bnShelter,
    sitting: bnSitting,
    tips: bnTips,
    training: bnTraining,
  },
  en: {
    admin: enAdmin,
    adoption: enAdoption,
    ai: enAi,
    auth: enAuth,
    booking: enBooking,
    calls: enCalls,
    common: enCommon,
    'dash-admin': enDashAdmin,
    'dash-consumer': enDashConsumer,
    'dash-core': enDashCore,
    'dash-work': enDashWork,
    health: enHealth,
    legal: enLegal,
    map: enMap,
    notifications: enNotifications,
    pets: enPets,
    provider: enProvider,
    rescue: enRescue,
    reviews: enReviews,
    services: enServices,
    shelter: enShelter,
    sitting: enSitting,
    tips: enTips,
    training: enTraining,
  },
};

function lookupNested(root: unknown, dotPath: string): string | undefined {
  let value: unknown = root;
  for (const segment of dotPath.split('.')) {
    if (value && typeof value === 'object' && segment in value) {
      value = (value as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }
  return typeof value === 'string' ? value : undefined;
}

/**
 * LocaleProvider for Web and App.
 * Manages active language state, persists selections to cookies/localStorage/AsyncStorage,
 * and updates DOM lang attribute when running in browser environments.
 */
export const LocaleProvider: React.FC<LocaleProviderProps> = ({
  initialLocale,
  storageAdapter,
  onLocaleChange,
  messages,
  children,
}) => {
  // Use WebStorageAdapter in browser, MemoryStorageAdapter elsewhere
  const activeAdapter = useMemo<LocaleStorageAdapter>(() => {
    if (storageAdapter) return storageAdapter;
    if (typeof window !== 'undefined') return new WebStorageAdapter();
    return new MemoryStorageAdapter(initialLocale ?? DEFAULT_LOCALE);
  }, [storageAdapter, initialLocale]);

  const [locale, setLocaleState] = useState<Locale>(() => {
    if (initialLocale && isValidLocale(initialLocale)) return initialLocale;
    const stored = activeAdapter.getLocale();
    if (stored && typeof (stored as Promise<Locale | null>).then !== 'function') {
      return (stored as Locale) ?? DEFAULT_LOCALE;
    }
    return DEFAULT_LOCALE;
  });

  // Async adapter resolution (e.g. AsyncStorage on mobile)
  useEffect(() => {
    if (initialLocale) return;
    const res = activeAdapter.getLocale();
    if (res && typeof (res as Promise<Locale | null>).then === 'function') {
      (res as Promise<Locale | null>).then((val) => {
        if (val && isValidLocale(val)) {
          setLocaleState(val);
        }
      });
    }
  }, [activeAdapter, initialLocale]);

  // Synchronize document HTML lang attribute on web
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback(
    async (newLocale: Locale) => {
      if (!isValidLocale(newLocale)) return;
      setLocaleState(newLocale);
      try {
        await activeAdapter.setLocale(newLocale);
      } catch {
        // storage write failure should not break UI
      }
      onLocaleChange?.(newLocale);
    },
    [activeAdapter, onLocaleChange]
  );

  const toggleLocale = useCallback(async () => {
    const nextLocale: Locale = locale === 'bn' ? 'en' : 'bn';
    await setLocale(nextLocale);
  }, [locale, setLocale]);

  // Deep dot-notation key lookup with namespace support and interpolation: {{param}}
  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      const hasNamespace = key.includes(':');
      const [ns, cleanKey] = hasNamespace
        ? [key.split(':')[0]!, key.split(':').slice(1).join(':')]
        : ['common', key];

      const customDict = messages?.[locale];
      const fallbackDict = defaultDict[locale];

      let resolved =
        (customDict ? lookupNested(customDict[ns] ?? customDict, cleanKey) : undefined) ??
        lookupNested(fallbackDict[ns], cleanKey) ??
        lookupNested(fallbackDict.common, cleanKey) ??
        // Some screens write the namespace with a dot: "booking.upcoming"
        (hasNamespace ? undefined : lookupNested(fallbackDict, key));

      if (resolved === undefined) {
        return cleanKey;
      }

      if (!params) return resolved;

      return resolved.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, match) => {
        const paramVal = params[match];
        return paramVal !== undefined ? String(paramVal) : `{{${match}}}`;
      });
    },
    [locale, messages]
  );

  const contextValue = useMemo<LocaleContextType>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      isBangla: locale === 'bn',
      isEnglish: locale === 'en',
      t,
    }),
    [locale, setLocale, toggleLocale, t]
  );

  return <LocaleContext.Provider value={contextValue}>{children}</LocaleContext.Provider>;
};

/**
 * Hook to access current locale and switch language.
 */
export function useLocale(): LocaleContextType {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }
  return context;
}

/**
 * Hook for translations with namespace support.
 */
export function useTranslation(defaultNamespace?: string) {
  const { locale, setLocale, toggleLocale, t: baseT } = useLocale();
  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      if (defaultNamespace && !key.includes(':')) {
        return baseT(`${defaultNamespace}:${key}`, params);
      }
      return baseT(key, params);
    },
    [defaultNamespace, baseT]
  );
  return {
    locale,
    setLocale,
    toggleLocale,
    t,
  };
}
