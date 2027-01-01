'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { DashboardLoading, WorkPageGate } from '@/components/dashboard';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
import { useSession } from '@/hooks/useSession';
import {
  dashboardHref,
  pickDashboard,
  readDashboardChoice,
} from '@/lib/dashboardRoles';

/** Sends each person to their own dashboard, or to the one they opened last. */
export default function DashboardPage() {
  const { locale } = useLocale();
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'ready' || !user) return;
    router.replace(dashboardHref(locale, pickDashboard(access, readDashboardChoice(user.id))));
  }, [status, user, access, locale, router]);

  // Everyone has at least one dashboard, so this only stops signed-out and failed sessions
  return (
    <WorkPageGate roles={access.allowed}>
      <DashboardLoading />
    </WorkPageGate>
  );
}
