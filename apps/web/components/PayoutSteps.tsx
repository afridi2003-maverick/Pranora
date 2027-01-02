'use client';

import React from 'react';
import { formatDate, useLocale } from '@pranora/i18n';
import { Check } from '@pranora/ui';
import type { ProviderPayoutItem } from '@pranora/api';

const REACHED: Record<string, number> = { pending: 1, processing: 2, completed: 3 };

/** How far a withdraw request is: asked for, accepted, sent. A refused one has no steps left to show. */
export function PayoutSteps({ payout }: { payout: ProviderPayoutItem }) {
  const { t, locale } = useLocale();
  const reached = REACHED[payout.status];
  if (!reached) return null;

  const steps: Array<[name: string, at: string | null | undefined]> = [
    ['asked', payout.created_at],
    // The row keeps only its last change, so this is known until the money is sent
    ['accepted', payout.status === 'processing' ? payout.updated_at : null],
    ['sent', payout.processed_at],
  ];

  return (
    <ol className="grid grid-cols-3" aria-label={t('common:payoutSteps.label')}>
      {steps.map(([name, at], index) => {
        const isDone = index < reached;
        const isNext = index === reached;
        return (
          <li key={name} aria-current={isNext ? 'step' : undefined} className="relative min-w-0 pr-2">
            {index < steps.length - 1 && (
              <span
                className={`absolute left-7 right-0 top-[13px] border-t-2 ${index + 1 < reached ? 'border-stroke-active' : 'border-stroke-medium'}`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-semibold ${
                isDone
                  ? 'border-stroke-active bg-app-tinted text-accent'
                  : isNext
                    ? 'border-stroke-active bg-app-card text-accent'
                    : 'border-stroke-medium bg-app-card text-content-secondary'
              }`}
              aria-hidden="true"
            >
              {isDone ? <Check className="h-4 w-4" /> : null}
            </span>
            <p className={`mt-1.5 break-words text-sm ${isDone ? 'font-semibold text-content-primary' : 'text-content-secondary'}`}>
              {t(`common:payoutSteps.${name}.${isDone ? 'done' : 'waiting'}`)}
            </p>
            {isDone && at && <p className="text-sm text-content-secondary">{formatDate(at, locale)}</p>}
          </li>
        );
      })}
    </ol>
  );
}
