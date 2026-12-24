'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { DashboardLoading } from '@/components/dashboard';
import { ProviderDashboard } from '@/features/provider';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
import { canOpenDashboard, dashboardHref } from '@/lib/dashboardRoles';

export default function ProviderDashboardPage() {
  const { locale } = useLocale();
  const router = useRouter();
  const { status, access } = useDashboardAccess();
  // Doctors have their own dashboard. Someone who also runs another service still needs this one.
  const isDoctorOnly =
    status === 'ready' && canOpenDashboard(access, 'doctor') && !canOpenDashboard(access, 'provider');

  useEffect(() => {
    if (isDoctorOnly) router.replace(dashboardHref(locale, 'doctor'));
  }, [isDoctorOnly, locale, router]);

  if (status === 'loading' || isDoctorOnly) return <DashboardLoading />;

  return (
    <div className="min-h-screen bg-app-bg text-content-primary pb-12">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <ProviderDashboard />
      </main>
    </div>
  );
}
