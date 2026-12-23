'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';

export interface StatCardProps {
  label: string;
  /** Numbers are written in the current language. Pass null when the value could not be loaded. */
  value: number | string | null;
  href?: string;
  tone?: 'default' | 'warning' | 'danger';
}

const TONES = {
  default: 'border-stroke-subtle bg-app-card text-content-primary',
  warning: 'border-warning-line bg-warning-soft text-warning',
  danger: 'border-danger-line bg-danger-soft text-danger',
};

export function StatCard({ label, value, href, tone = 'default' }: StatCardProps) {
  const { locale } = useLocale();
  const box = `block rounded-2xl border p-4 ${TONES[tone]}`;
  const content = (
    <>
      <span className={`block text-sm ${tone === 'default' ? 'text-content-secondary' : ''}`}>
        {label}
      </span>
      <span className="mt-1 block text-2xl font-bold tabular-nums">
        {value === null ? '—' : typeof value === 'number' ? formatNumber(value, locale) : value}
      </span>
    </>
  );

  return href ? (
    <Link href={href} className={`${box} transition-colors hover:border-stroke-active`}>
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
}
