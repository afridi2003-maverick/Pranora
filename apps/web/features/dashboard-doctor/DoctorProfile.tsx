'use client';

import React from 'react';
import { getMyVetProfile, type MyVetProfile } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';
import { DoctorProfileForm } from './DoctorProfileForm';

/** What pet owners see about this doctor. */
export function DoctorProfile({ inDetails = false }: { inDetails?: boolean }) {
  const { t } = useLocale();
  const { user } = useSession();
  const [profile, , loadState] = useLiveData<MyVetProfile | null>(
    (client) => getMyVetProfile(client, user!.id),
    { empty: null, sample: () => demoWork().vetProfile }
  );

  return (
    <>
      {!inDetails && (
        <PageHeading
          title={t('dash-work:doctor.profile.title')}
          text={t('dash-work:doctor.profile.text')}
        />
      )}
      <LoadGate state={loadState}>
        {profile ? (
          <DoctorProfileForm profile={profile} onSaved={loadState.reload} />
        ) : (
          <EmptyState title={t('dash-work:doctor.profile.none')} />
        )}
      </LoadGate>
    </>
  );
}
