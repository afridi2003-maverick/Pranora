'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { PageHeading } from '@/components/dashboard';
import { SignInNotice } from '@/components/SignInNotice';
import { ConsumerDashboard } from '@/features/dashboard-consumer';
import { useSession } from '@/hooks/useSession';

/** AppShell puts the consumer menu around this page. */
export default function ConsumerDashboardPage() {
  const { t } = useLocale();
  const { isLoading, isAuthenticated } = useSession();

  return (
    <>
      <PageHeading title={t('dash-consumer:title')} text={t('dash-consumer:subtitle')} />
      {isLoading || isAuthenticated ? <ConsumerDashboard /> : <SignInNotice />}
    </>
  );
}
