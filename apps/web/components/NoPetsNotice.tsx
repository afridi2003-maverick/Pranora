'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';

/** Shown on pages that need a pet when the person has not added one yet. */
export function NoPetsNotice() {
  const { t, locale } = useLocale();
  return (
    <Card className="p-8 text-center space-y-4">
      <p className="text-content-primary">{t('pets:needPet.message')}</p>
      <Link
        href={`/${locale}/pets`}
        className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-sm font-semibold hover:opacity-90"
      >
        {t('pets:needPet.action')}
      </Link>
    </Card>
  );
}
