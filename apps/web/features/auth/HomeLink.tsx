'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { House } from '@pranora/ui';

/** The way back to the landing page. Sign-in pages have no menu bar. */
export function HomeLink() {
  const { locale, t } = useLocale();
  return (
    <Link
      href={`/${locale}`}
      className="inline-flex min-h-12 items-center gap-2 rounded-full border border-stroke-subtle bg-app-card px-4 text-sm font-medium text-content-primary transition-colors hover:border-accent hover:text-accent"
    >
      <House className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t('common:closed.home')}
    </Link>
  );
}
