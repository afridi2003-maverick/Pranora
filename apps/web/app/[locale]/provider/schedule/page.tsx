'use client';

import React, { Suspense } from 'react';
import { VetScheduleManager } from '@/features/provider';

/** AppShell brings the main area, and the menu for doctors. */
export default function VetSchedulePage() {
  return (
    <Suspense>
      <VetScheduleManager />
    </Suspense>
  );
}
