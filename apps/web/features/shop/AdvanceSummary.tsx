'use client';

import React from 'react';
import { formatCurrency, useLocale } from '@pranora/i18n';

interface AdvanceSummaryProps {
  advance: number;
  total: number;
}

/** What is paid now, and what is left for the delivery. */
export function AdvanceSummary({ advance, total }: AdvanceSummaryProps) {
  const { t, locale } = useLocale();
  return (
    <dl className="space-y-1.5 text-base">
      <div className="flex justify-between gap-3 font-bold text-accent">
        <dt>{t('services:shop.advance.now')}</dt>
        <dd>{formatCurrency(advance, locale)}</dd>
      </div>
      <div className="flex justify-between gap-3 text-content-primary">
        <dt>{t('services:shop.advance.onDelivery')}</dt>
        <dd>{formatCurrency(total - advance, locale)}</dd>
      </div>
    </dl>
  );
}
