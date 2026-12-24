import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { CallRoomPage } from '@/features/calls';

export const metadata: Metadata = { robots: { index: false } };

export default function CallRoomRoute() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 pb-28 sm:px-6">
      <Suspense>
        <CallRoomPage />
      </Suspense>
    </main>
  );
}
