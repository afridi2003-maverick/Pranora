'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';

/** Shown to signed-in people who open a clinic page without owning a clinic. */
export function NoClinicNotice() {
  const { t, locale } = useLocale();
  return (
    <Card className="border-stroke-subtle p-8 text-center space-y-4">
      <p className="text-content-primary">{t('booking:provider.noClinic')}</p>
      <Link
        href={`/${locale}/provider/onboarding`}
        className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-base font-semibold hover:opacity-90"
      >
        {t('booking:provider.registerClinic')}
      </Link>
    </Card>
  );
}
