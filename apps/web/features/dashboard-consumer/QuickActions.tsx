'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { AlertCircle, HeartHandshake, ShoppingBag, Sparkles, Stethoscope } from '@pranora/ui';
import { DashboardSection, IconTile } from '../../components/dashboard';
import { useCanUseAssistant } from '../../hooks/useDashboardAccess';

const ACTIONS = [
  { key: 'vet', page: 'clinics', Icon: Stethoscope },
  { key: 'rescue', page: 'rescue/report', Icon: HeartHandshake },
  { key: 'shop', page: 'shop', Icon: ShoppingBag },
  { key: 'assistant', page: 'assistant', Icon: Sparkles },
  { key: 'emergency', page: 'emergency', Icon: AlertCircle },
] as const;

export function QuickActions() {
  const { t, locale } = useLocale();
  const hasAssistant = useCanUseAssistant();
  return (
    <DashboardSection title={t('dash-consumer:quick.title')}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {ACTIONS.filter(({ key }) => key !== 'assistant' || hasAssistant).map(({ key, page, Icon }) => (
          <li key={key} className={key === 'emergency' ? 'col-span-2 sm:col-span-1' : undefined}>
            <Link
              href={`/${locale}/${page}`}
              className={`flex h-full min-h-[64px] items-center gap-3 rounded-2xl border bg-app-card p-3 text-base font-semibold shadow-1 transition-colors sm:flex-col sm:items-start sm:p-4 ${
                key === 'emergency'
                  ? 'border-danger-line text-danger'
                  : 'border-stroke-subtle text-content-primary hover:border-stroke-active'
              }`}
            >
              <IconTile Icon={Icon} tone={key === 'emergency' ? 'danger' : 'default'} />
              {t(`dash-consumer:quick.${key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
