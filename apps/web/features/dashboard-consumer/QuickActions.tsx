'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { AlertCircle, HeartHandshake, ShoppingBag, Sparkles, Stethoscope } from '@pranora/ui';
import { DashboardSection } from '../../components/dashboard';

const ACTIONS = [
  { key: 'vet', page: 'clinics', Icon: Stethoscope },
  { key: 'rescue', page: 'rescue/report', Icon: HeartHandshake },
  { key: 'shop', page: 'shop', Icon: ShoppingBag },
  { key: 'assistant', page: 'assistant', Icon: Sparkles },
  { key: 'emergency', page: 'emergency', Icon: AlertCircle },
] as const;

export function QuickActions() {
  const { t, locale } = useLocale();
  return (
    <DashboardSection title={t('dash-consumer:quick.title')}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {ACTIONS.map(({ key, page, Icon }) => (
          <li key={key} className={key === 'emergency' ? 'col-span-2 sm:col-span-1' : undefined}>
            <Link
              href={`/${locale}/${page}`}
              className={`flex h-full min-h-[64px] items-center gap-3 rounded-2xl border px-4 py-3 text-base font-semibold transition-colors ${
                key === 'emergency'
                  ? 'border-danger-line bg-danger-soft text-danger'
                  : 'border-stroke-subtle bg-app-card text-content-primary hover:border-stroke-active'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${key === 'emergency' ? '' : 'text-accent'}`}
                aria-hidden="true"
              />
              {t(`dash-consumer:quick.${key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
