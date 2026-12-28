import React from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AppStateView } from '../../components/ui';

/** Shown to signed-in people who open a clinic screen without owning a clinic. */
export function NoClinicNotice() {
  const { t } = useLocale();
  const router = useRouter();
  return (
    <AppStateView
      icon="calendar"
      title={t('booking:provider.noClinic')}
      actionTitle={t('booking:provider.registerClinic')}
      onAction={() => router.navigate('/provider/onboarding' as never)}
    />
  );
}
