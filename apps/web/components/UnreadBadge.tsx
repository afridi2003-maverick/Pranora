'use client';

import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { useUnreadNotifications } from '../hooks/useUnreadNotifications';

/** The number on a bell. Its parent must be `relative` and name the number for screen readers. */
export function UnreadBadge() {
  const { locale } = useLocale();
  const { unread } = useUnreadNotifications();
  if (unread === 0) return null;
  return (
    <span
      aria-hidden="true"
      data-unread-badge
      className="absolute -right-1.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-btn-primary px-1 text-[11px] font-bold leading-none text-btn-primary-text"
    >
      {formatNumber(Math.min(unread, 99), locale)}
      {unread > 99 && '+'}
    </span>
  );
}

/** What a bell is called, with the number of unread notifications. */
export function useBellLabel(): string {
  const { t, locale } = useLocale();
  const { unread } = useUnreadNotifications();
  return unread > 0
    ? t('dash-core:menu.unread', { count: formatNumber(unread, locale) })
    : t('dash-consumer:links.notifications');
}
