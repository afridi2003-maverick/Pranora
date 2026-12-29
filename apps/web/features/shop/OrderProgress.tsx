'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Check, House, Package, ShoppingBag, Truck } from '@pranora/ui';
import type { OrderStatus } from '@pranora/validation';

const STEPS = [
  { status: 'placed', Icon: ShoppingBag },
  { status: 'confirmed', Icon: Check },
  { status: 'shipped', Icon: Truck },
  { status: 'delivered', Icon: House },
] as const satisfies ReadonlyArray<{ status: OrderStatus; Icon: typeof Package }>;

/** How far an order has come. A cancelled or returned order is no longer on its way. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const { t } = useLocale();
  const reached = STEPS.findIndex((step) => step.status === status);
  if (reached < 0) return null;

  return (
    <ol aria-label={t('services:shop.track.label')} className="grid grid-cols-4 py-4">
      {STEPS.map(({ status: step, Icon }, index) => {
        const isDone = index <= reached;
        return (
          <li
            key={step}
            aria-current={index === reached ? 'step' : undefined}
            className="relative flex flex-col items-center gap-2 px-1 text-center"
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`absolute right-1/2 top-5 h-1 w-full -translate-y-1/2 ${
                  isDone ? 'bg-green-600' : 'bg-stroke-subtle'
                }`}
              />
            )}
            <span
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 ${
                isDone
                  ? 'border-green-600 bg-green-600 text-white'
                  : 'border-stroke-medium bg-app-card text-content-secondary'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={`text-sm leading-snug ${
                index === reached ? 'font-bold text-content-primary' : 'text-content-secondary'
              }`}
            >
              {t(`services:shop.track.${step}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
