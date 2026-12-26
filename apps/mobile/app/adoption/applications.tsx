import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  getMyApplicationsWithListings,
  withdrawAdoptionApplication,
  type AdoptionApplicationWithListing,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AdoptionApplicationStatusTracker, MOCK_MY_APPLICATIONS } from '../../features/adoption';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';

export default function MyAdoptionApplicationsScreen() {
  const router = useRouter();
  const { user } = useSession();
  const { colors } = useTheme();

  const [applications, state] = useLiveData<AdoptionApplicationWithListing[]>(
    (client) => getMyApplicationsWithListings(client, user!.id),
    { empty: [], sample: MOCK_MY_APPLICATIONS }
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LoadGate state={state}>
        <AdoptionApplicationStatusTracker
          applications={applications}
          onWithdrawApplication={(id) =>
            state.save(async (client) => {
              await withdrawAdoptionApplication(client, id, user!.id);
            })
          }
          onViewListing={(id) => router.push(`/adoption?listingId=${id}` as never)}
          onGoToHandover={(id) => router.push(`/adoption/handover/${id}` as never)}
        />
      </LoadGate>
    </View>
  );
}
