'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Bell } from '@pranora/ui';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';

/** Tells someone who opens their dashboard that notifications are waiting. */
export function UnreadNotice() {
  const { t, locale } = useLocale();
  const { unread } = useUnreadNotifications();
  if (unread === 0) return null;
  return (
    <Link
      href={`/${locale}/notifications`}
      className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-stroke-active bg-app-tinted px-4 py-3 text-base text-content-primary transition-colors hover:bg-app-elevated"
    >
      <Bell className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1 font-semibold">
        {t(`notifications:${unread === 1 ? 'waitingOne' : 'waiting'}`, {
          count: formatNumber(unread, locale),
        })}
      </span>
      <span className="shrink-0 font-semibold text-accent">{t('notifications:see')}</span>
    </Link>
  );
}
