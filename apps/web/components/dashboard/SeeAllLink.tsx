'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from '@pranora/ui';
import { useLocale } from '@pranora/i18n';

/** The "See all" link beside a section title on the doctor, shop and rescuer overviews. */
export function SeeAllLink({ href, section }: { href: string; section: string }) {
  const { t } = useLocale();
  return (
    <Link
      href={href}
      className="inline-flex min-h-[48px] items-center gap-1 text-base font-semibold text-accent underline-offset-4 hover:underline"
    >
      {t('dash-work:common.seeAll')}
      <span className="sr-only">: {section}</span>
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}
