'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { getMyServiceJobs } from '@pranora/api';
import { useLiveData } from '../../hooks/useLiveData';

/** The way to a sitter's or trainer's own bookings. Other people do not see it. */
export function WorkerJobsLink() {
  const { t, locale } = useLocale();
  const [isWorker] = useLiveData<boolean>(
    async (client) => (await getMyServiceJobs(client)).isWorker,
    { empty: false, sample: true }
  );
  if (!isWorker) return null;
  return (
    <Link
      href={`/${locale}/sitting/jobs`}
      className="mt-4 inline-flex min-h-[48px] items-center font-semibold text-accent underline"
    >
      {t('sitting:jobs.link')}
    </Link>
  );
}
