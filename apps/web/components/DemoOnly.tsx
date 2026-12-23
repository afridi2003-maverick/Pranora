'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Skeleton } from '@pranora/ui';
import { useSession } from '../hooks/useSession';

/**
 * Shows a sample-only page in demo mode. In the live app it moves on to `liveHref`,
 * the real page for the same job (path without the locale).
 */
export function DemoOnly({ liveHref, children }: { liveHref: string; children: React.ReactNode }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { isLive, isLoading } = useSession();

  useEffect(() => {
    if (!isLoading && isLive) router.replace(`/${locale}${liveHref}`);
  }, [isLoading, isLive, router, locale, liveHref]);

  if (isLoading || isLive) {
    return (
      <main className="max-w-6xl mx-auto px-4 py-8">
        <Skeleton className="h-48 w-full rounded-xl" />
      </main>
    );
  }
  return <main>{children}</main>;
}
