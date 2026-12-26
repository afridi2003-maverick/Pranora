import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { getFollowupDetails, submitAdoptionFollowup, type FollowupDetails } from '@pranora/api';
import { LoadGate } from '../../../components/LoadGate';
import { AppStateView } from '../../../components/ui';
import {
  AdoptionFollowupCard,
  findFollowupById,
  getFollowupsForHandover,
  isRecordId,
} from '../../../features/adoption';
import { useLiveData } from '../../../hooks/useLiveData';
import { useSession } from '../../../hooks/useSession';
import { isPhotoError, photosToSend } from '../../../lib/photos';
import { useTheme } from '../../../theme/ThemeProvider';

export default function AdoptionFollowupScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const { user } = useSession();
  // The link can carry a follow-up id or a handover id
  const { id = '' } = useLocalSearchParams<{ id?: string }>();

  const [followups, state] = useLiveData<FollowupDetails[]>(
    async (client) => (isRecordId(id) ? getFollowupDetails(client, id) : []),
    {
      empty: [],
      sample: getFollowupsForHandover(findFollowupById(id)?.followup.handover_id ?? id),
      deps: [id],
    }
  );

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {followups.length > 0 ? (
        <AdoptionFollowupCard
          followups={followups}
          currentUserId={user?.id}
          initialSelectedId={followups.some((f) => f.followup.id === id) ? id : undefined}
          onOpenMap={() => router.navigate('/map' as never)}
          onSubmitFollowup={(followupId, { wellbeing, note, photos }) =>
            state.save(
              async (client) => {
                await submitAdoptionFollowup(client, followupId, wellbeing, note, photosToSend(photos));
              },
              (error) => t(isPhotoError(error) ? 'common:photo.notSent' : 'common:load.actionFailed')
            )
          }
          onBack={() => router.back()}
        />
      ) : (
        <View style={{ padding: spacing.lg }}>
          <AppStateView title={t('adoption:followup.none')} />
        </View>
      )}
    </View>
  );
}
