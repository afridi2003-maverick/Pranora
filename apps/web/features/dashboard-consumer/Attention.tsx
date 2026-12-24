'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { AlertCircle, ArrowRight } from '@pranora/ui';
import { DashboardSection, IconTile } from '../../components/dashboard';
import type { LiveState } from '../../hooks/useLiveData';
import { formatTime } from '../../lib/booking';
import { findAttention } from './findAttention';
import type { BookingItem, VaccineItem } from './data';

interface AttentionProps {
  bookings: BookingItem[];
  bookingsState: LiveState;
  vaccines: VaccineItem[];
  vaccinesState: LiveState;
}

/** What cannot wait. Hidden when there is nothing, but it says so when a check failed. */
export function Attention({ bookings, bookingsState, vaccines, vaccinesState }: AttentionProps) {
  const { t, locale, isBangla } = useLocale();
  const { today, unpaid, overdueVaccines } = findAttention(bookings, vaccines);
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-consumer:attention.${key}`, params);
  const clinic = (b: BookingItem) =>
    (isBangla && b.location?.name_bn) || b.location?.name_en || b.code;

  const items = [
    ...today.map((b) => ({
      key: `today-${b.id}`,
      href: `/${locale}/bookings`,
      label: text('today', {
        time: formatTime(b.starts_at!, isBangla),
        clinic: clinic(b),
      }),
    })),
    ...(overdueVaccines > 0
      ? [
          {
            key: 'vaccines',
            href: `/${locale}/vaccination`,
            label: text('vaccines', { count: formatNumber(overdueVaccines, locale) }),
          },
        ]
      : []),
    ...unpaid.map((b) => ({
      key: `unpaid-${b.id}`,
      href: `/${locale}/bookings`,
      label: text('unpaid', { clinic: clinic(b), code: b.code }),
    })),
  ];
  const failed = bookingsState.status === 'error' || vaccinesState.status === 'error';
  if (items.length === 0 && !failed) return null;

  return (
    <DashboardSection title={text('title')}>
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-warning-line bg-app-card px-4 py-3 text-base font-semibold text-content-primary shadow-1 transition-shadow hover:shadow-2"
              >
                <IconTile Icon={AlertCircle} tone="warning" />
                <span className="min-w-0 flex-1 break-words">{item.label}</span>
                <ArrowRight className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {failed && <p className="text-base text-content-secondary">{text('incomplete')}</p>}
    </DashboardSection>
  );
}
