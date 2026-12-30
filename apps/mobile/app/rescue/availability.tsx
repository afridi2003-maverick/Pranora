import React from 'react';
import { getRescuerProfile, upsertRescuerProfile, type RescuerProfileRow } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { RescuerPage, RescuerProfileCard } from '../../features/rescue';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

/** When, where and for which animals a rescuer can be offered cases. */
export default function RescuerAvailabilityScreen() {
  const { t } = useLocale();
  return (
    <RescuerPage
      title={t('dash-work:rescuer.availability.title')}
      text={t('dash-work:rescuer.availability.text')}
    >
      {() => <Availability />}
    </RescuerPage>
  );
}

function Availability() {
  const { user } = useSession();
  const [profile, state] = useLiveData<RescuerProfileRow | null>(
    (client) => getRescuerProfile(client, user!.id),
    { empty: null, sample: null }
  );
  return (
    <LoadGate state={state}>
      <RescuerProfileCard
        profile={profile}
        onSave={(change) =>
          state.save(async (client) => {
            await upsertRescuerProfile(client, { userId: user!.id, ...change });
          })
        }
      />
    </LoadGate>
  );
}
