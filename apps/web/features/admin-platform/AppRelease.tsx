'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { AdminAppReleaseCard } from '@/components/AdminAppReleaseCard';
import { PageHeading } from '@/components/dashboard';

/** The app downloads, for admins and super admins. */
export function AppRelease() {
  const { t } = useLocale();
  return (
    <>
      <PageHeading
        title={t('dash-admin:super.release.title')}
        text={t('dash-admin:super.release.subtitle')}
      />
      <AdminAppReleaseCard />
    </>
  );
}
