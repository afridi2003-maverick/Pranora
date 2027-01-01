'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { PageHeading, RoleGate } from '@/components/dashboard';
import { SignInNotice } from '@/components/SignInNotice';
import { ConsumerDashboard } from '@/features/dashboard-consumer';
import { useDashboardAccess } from '@/hooks/useDashboardAccess';
import { useSession } from '@/hooks/useSession';
import { canOpenDashboard } from '@/lib/dashboardRoles';

/** AppShell puts the consumer menu around this page. */
export default function ConsumerDashboardPage() {
  const { t } = useLocale();
  const { isLoading, isAuthenticated } = useSession();
  const { status, access } = useDashboardAccess();

  // AppShell leaves the menu out as well, so the message can bring its own main area
  if (status === 'ready' && !canOpenDashboard(access, 'consumer')) {
    return <RoleGate role="consumer">{null}</RoleGate>;
  }

  return (
    <>
      <PageHeading title={t('dash-consumer:title')} text={t('dash-consumer:subtitle')} />
      {isLoading || isAuthenticated ? <ConsumerDashboard /> : <SignInNotice />}
    </>
  );
}
