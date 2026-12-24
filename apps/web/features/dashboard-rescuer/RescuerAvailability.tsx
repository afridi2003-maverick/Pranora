'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { getRescuerProfile, type RescuerProfileRow } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';
import { AvailabilityForm } from './AvailabilityForm';
import { RescuerPage } from './RescuerPage';

export function RescuerAvailability() {
  const { t } = useLocale();
  const { user } = useSession();
  const [profile, , loadState] = useLiveData<RescuerProfileRow | null>(
    (client) => getRescuerProfile(client, user!.id),
    { empty: null, sample: () => demoWork().rescuer }
  );
  return (
    <RescuerPage
      title={t('dash-work:rescuer.availability.title')}
      text={t('dash-work:rescuer.availability.text')}
    >
      {() => (
        <LoadGate state={loadState}>
          <AvailabilityForm profile={profile} />
        </LoadGate>
      )}
    </RescuerPage>
  );
}
