import React, { Suspense } from 'react';
import { DigitalPrescriptionForm } from '@/features/health';

/** AppShell brings the main area, and the menu for doctors. */
export default function DigitalPrescriptionPage() {
  return (
    <Suspense>
      <DigitalPrescriptionForm />
    </Suspense>
  );
}
