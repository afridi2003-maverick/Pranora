'use client';

import React from 'react';
import { MovedForDoctors } from '@/features/dashboard-doctor';
import { ProviderDashboard } from '@/features/provider';

/** For providers who are no doctor or shop. AppShell brings the main area. */
export default function ProviderDashboardPage() {
  return (
    <MovedForDoctors to="dashboard/doctor">
      <ProviderDashboard />
    </MovedForDoctors>
  );
}
