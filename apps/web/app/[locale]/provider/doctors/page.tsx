'use client';

import React from 'react';
import { ClinicDoctors, MovedForDoctors } from '@/features/dashboard-doctor';

/** AppShell puts the menu and the role check around this page. */
export default function ClinicDoctorsPage() {
  return (
    <MovedForDoctors to="dashboard/doctor/profile?section=doctors">
      <ClinicDoctors />
    </MovedForDoctors>
  );
}
