'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { DashboardLoading, RoleGate } from '@/components/dashboard';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
import { useSession } from '@/hooks/useSession';
import {
  canOpenDashboard,
  dashboardHref,
  pickDashboard,
  readDashboardChoice,
  readSigninRole,
  saveDashboardChoice,
} from '@/lib/dashboardRoles';

/** Sends each person to their own dashboard, or to the one they chose at sign in (`?as=`). */
export default function DashboardPage() {
  const { locale } = useLocale();
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'ready' || !user) return;
    const chosen = readSigninRole(new URLSearchParams(window.location.search).get('as'));
    if (chosen && canOpenDashboard(access, chosen)) saveDashboardChoice(user.id, chosen);
    // Without the role, that dashboard itself says why it is closed and how to apply
    router.replace(
      dashboardHref(locale, chosen ?? pickDashboard(access, readDashboardChoice(user.id)))
    );
  }, [status, user, access, locale, router]);

  // Everyone may open the consumer dashboard, so this only stops signed-out and failed sessions
  return (
    <RoleGate role="consumer">
      <DashboardLoading />
    </RoleGate>
  );
}
