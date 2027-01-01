'use client';

import React from 'react';
import { ClinicSetup, MovedForDoctors } from '@/features/dashboard-doctor';

/** AppShell puts the menu around this page. */
export default function ClinicSetupPage() {
  return (
    <MovedForDoctors to="dashboard/doctor/profile?section=clinic">
      <ClinicSetup />
    </MovedForDoctors>
  );
}
