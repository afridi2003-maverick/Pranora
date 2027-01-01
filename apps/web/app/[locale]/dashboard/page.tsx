'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { DashboardLoading, SignedInGate } from '@/components/dashboard';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
import { useSession } from '@/hooks/useSession';
import {
  ROLES_PATH,
  dashboardHref,
  pickDashboard,
  readDashboardChoice,
} from '@/lib/dashboardRoles';

/** Sends each person to their own dashboard, or to the one they opened last. Without one, to their roles. */
export default function DashboardPage() {
  const { locale } = useLocale();
  const { user } = useSession();
  const { status, access } = useDashboardAccess();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'ready' || !user) return;
    router.replace(
      access.allowed.length > 0
        ? dashboardHref(locale, pickDashboard(access, readDashboardChoice(user.id)))
        : `/${locale}${ROLES_PATH}`
    );
  }, [status, user, access, locale, router]);

  return (
    <SignedInGate>
      <DashboardLoading />
    </SignedInGate>
  );
}
