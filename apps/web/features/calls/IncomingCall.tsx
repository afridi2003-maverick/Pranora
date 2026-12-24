'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Video } from '@pranora/ui';
import { subscribeToNotifications } from '@pranora/api';
import { useSession } from '../../hooks/useSession';

/** After this long the other person has probably given up waiting. */
const SHOW_MS = 120_000;

interface Waiting {
  title: string;
  query: string;
}

/** Tells someone, on any page, that the other person is already waiting in their call. */
export function IncomingCall() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive, accessToken } = useSession();
  const pathname = usePathname() ?? '';
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const userId = isLive && accessToken ? user?.id : undefined;

  useEffect(() => {
    if (!userId) return;
    const stop = subscribeToNotifications(supabase, userId, ({ data, titleEn, titleBn }) => {
      const { type, consultationId, bookingId } = (data ?? {}) as Record<string, unknown>;
      if (type !== 'call_waiting') return;
      const query = consultationId ? `consult=${consultationId}` : `booking=${bookingId}`;
      setWaiting({ title: (locale === 'bn' ? titleBn : titleEn) ?? '', query });
    });
    return () => {
      stop();
      setWaiting(null);
    };
  }, [supabase, userId, locale]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const inRoom = pathname.includes('/calls/room');
  useEffect(() => {
    if (inRoom) setWaiting(null);
  }, [inRoom, waiting]);

  if (!waiting || inRoom) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-24 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-2xl border border-stroke-active bg-app-card p-4 shadow-3"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-app-tinted text-accent">
        <Video className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 font-semibold text-content-primary">{waiting.title}</p>
      <div className="flex w-full gap-2">
        <Link
          href={`/${locale}/calls/room?${waiting.query}`}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-pill bg-btn-primary px-5 font-medium text-btn-primary-text hover:opacity-90"
        >
          {t('calls:incoming.join')}
        </Link>
        <Button variant="ghost" onClick={() => setWaiting(null)}>
          {t('calls:incoming.later')}
        </Button>
      </div>
    </div>
  );
}
