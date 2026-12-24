'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { CallRoom } from './CallRoom';

/** Opens the call named in the address: ?consult=<id> or ?booking=<id>. */
export function CallRoomPage() {
  const { locale } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const consultationId = params.get('consult');
  const target = consultationId ? { consultationId } : { bookingId: params.get('booking') ?? '' };

  return (
    <CallRoom
      // A different call starts from a clean room
      key={params.toString()}
      target={target}
      onBack={() => {
        if (window.history.length > 1) router.back();
        else router.push(`/${locale}/online-consult`);
      }}
    />
  );
}
