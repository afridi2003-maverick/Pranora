'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { useDashboardAccess } from '../../hooks/useDashboardAccess';
import { canOpenDashboard } from '../../lib/dashboardRoles';

/** Old clinic pages. Doctors have them in their own dashboard; other providers still use them here. */
export function MovedForDoctors({ to, children }: { to: string; children: React.ReactNode }) {
  const { locale } = useLocale();
  const { access } = useDashboardAccess();
  const router = useRouter();
  const isDoctor = canOpenDashboard(access, 'doctor');

  useEffect(() => {
    if (isDoctor) router.replace(`/${locale}/${to}`);
  }, [isDoctor, router, locale, to]);

  return isDoctor ? null : <>{children}</>;
}
