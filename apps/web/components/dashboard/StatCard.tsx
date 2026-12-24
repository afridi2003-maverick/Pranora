'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { ArrowRight, type LucideIcon } from '@pranora/ui';
import { IconTile, type Tone } from './IconTile';

export interface StatCardProps {
  label: string;
  /** Numbers are written in the current language. Pass null when the value could not be loaded. */
  value: number | string | null;
  icon?: LucideIcon;
  href?: string;
  tone?: Tone;
}

const BORDERS: Record<Tone, string> = {
  default: 'border-stroke-subtle',
  warning: 'border-warning-line',
  danger: 'border-danger-line',
};

export function StatCard({ label, value, icon, href, tone = 'default' }: StatCardProps) {
  const { locale } = useLocale();
  const box = `flex h-full flex-col-reverse justify-end gap-2 rounded-2xl border bg-app-card p-4 shadow-1 ${BORDERS[tone]}`;
  const content = (
    <>
      <span className="block text-sm text-content-secondary">{label}</span>
      <span className="flex items-center gap-3">
        {icon && <IconTile Icon={icon} tone={tone} />}
        <span className="min-w-0 flex-1 break-words text-2xl font-bold tabular-nums text-content-primary">
          {value === null ? '—' : typeof value === 'number' ? formatNumber(value, locale) : value}
        </span>
        {href && (
          <ArrowRight
            className="h-4 w-4 shrink-0 text-content-secondary transition-transform group-hover:translate-x-0.5 group-hover:text-accent motion-reduce:transform-none"
            aria-hidden="true"
          />
        )}
      </span>
    </>
  );

  return href ? (
    <Link
      href={href}
      className={`group ${box} transition-[border-color,box-shadow] hover:border-stroke-active hover:shadow-2`}
    >
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
}
