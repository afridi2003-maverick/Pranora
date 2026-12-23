'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { DashboardSection, DashboardShell, LinkGrid, RoleGate } from '@/components/dashboard';

export default function DoctorDashboardPage() {
  const { t, locale } = useLocale();
  const links = [
    { href: `/${locale}/provider/dashboard`, label: t('dash-work:doctor.links.clinic') },
    { href: `/${locale}/provider/bookings`, label: t('dash-work:doctor.links.bookings') },
    { href: `/${locale}/provider/schedule`, label: t('dash-work:doctor.links.schedule') },
    { href: `/${locale}/provider/prescription`, label: t('dash-work:doctor.links.prescription') },
    { href: `/${locale}/provider/payouts`, label: t('dash-work:doctor.links.payouts') },
  ];

  return (
    <RoleGate role="doctor">
      <DashboardShell
        role="doctor"
        title={t('dash-work:doctor.title')}
        navItems={[
          { href: `/${locale}/dashboard/doctor`, label: t('dash-core:overview'), exact: true },
          ...links,
        ]}
      >
        <DashboardSection title={t('dash-core:quickLinks')}>
          <LinkGrid items={links} />
        </DashboardSection>
      </DashboardShell>
    </RoleGate>
  );
}
