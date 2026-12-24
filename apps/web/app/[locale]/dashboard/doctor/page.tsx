'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardShell, RoleGate } from '@/components/dashboard';
import { DoctorDashboard } from '@/features/dashboard-doctor';
import { useSession } from '@/hooks/useSession';

export default function DoctorDashboardPage() {
  const { t, locale } = useLocale();
  const { providerTypes } = useSession();
  // All of a clinic's bookings and its earnings belong to the owner, not to vets who work there.
  const ownerLinks = providerTypes.length
    ? [
        { href: `/${locale}/provider/bookings`, label: t('dash-work:doctor.links.bookings') },
        { href: `/${locale}/provider/payouts`, label: t('dash-work:doctor.links.payouts') },
      ]
    : [];

  return (
    <RoleGate role="doctor">
      <DashboardShell
        role="doctor"
        title={t('dash-work:doctor.title')}
        navItems={[
          { href: `/${locale}/dashboard/doctor`, label: t('dash-core:overview'), exact: true },
          { href: `/${locale}/provider/schedule`, label: t('dash-work:doctor.links.schedule') },
          { href: `/${locale}/provider/prescription`, label: t('dash-work:doctor.links.prescription') },
          ...ownerLinks,
        ]}
      >
        <DoctorDashboard />
      </DashboardShell>
    </RoleGate>
  );
}
