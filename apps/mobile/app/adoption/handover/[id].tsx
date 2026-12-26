import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { confirmHandover, getHandoverDetails, type HandoverDetails } from '@pranora/api';
import { LoadGate } from '../../../components/LoadGate';
import { AppStateView } from '../../../components/ui';
import { AdoptionHandoverCard, findHandoverByIdOrListing, isRecordId } from '../../../features/adoption';
import { useLiveData } from '../../../hooks/useLiveData';
import { useSession } from '../../../hooks/useSession';
import { useTheme } from '../../../theme/ThemeProvider';

export default function AdoptionHandoverScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const { user } = useSession();
  // The link can carry a handover id or a listing id
  const { id = '' } = useLocalSearchParams<{ id?: string }>();

  const [details, state] = useLiveData<HandoverDetails | null>(
    async (client) => (isRecordId(id) ? getHandoverDetails(client, id) : null),
    { empty: null, sample: findHandoverByIdOrListing(id) ?? null, deps: [id] }
  );

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {details ? (
        <AdoptionHandoverCard
          details={details}
          currentUserId={user?.id}
          onConfirmHandover={(handoverId) =>
            state.save(async (client) => {
              await confirmHandover(client, handoverId);
            })
          }
          onGoToFollowup={(handoverId) => router.push(`/adoption/followup/${handoverId}` as never)}
          onBack={() => router.back()}
        />
      ) : (
        <View style={{ padding: spacing.lg }}>
          <AppStateView title={t('adoption:handover.none')} />
        </View>
      )}
    </View>
  );
}
