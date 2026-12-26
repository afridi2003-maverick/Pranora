import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  getAdoptionListingById,
  getMyApplications,
  submitAdoptionApplication,
  type AdoptionListingRow,
} from '@pranora/api';
import { LoadGate } from '../../../components/LoadGate';
import { AppStateView } from '../../../components/ui';
import { AdoptionApplicationForm, isRecordId, MOCK_ADOPTION_LISTINGS } from '../../../features/adoption';
import { useLiveData } from '../../../hooks/useLiveData';
import { useSession } from '../../../hooks/useSession';
import { useTheme } from '../../../theme/ThemeProvider';

interface ApplyData {
  listing: AdoptionListingRow | null;
  /** The database takes one application per person for each animal, even after a withdrawal. */
  hasApplied: boolean;
}

export default function AdoptionApplyScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const { user } = useSession();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const [isSent, setIsSent] = useState(false);

  const [{ listing, hasApplied }, state] = useLiveData<ApplyData>(
    async (client) => {
      if (!isRecordId(id)) return { listing: null, hasApplied: false };
      const [listing, applications] = await Promise.all([
        getAdoptionListingById(client, id),
        getMyApplications(client, user!.id),
      ]);
      return {
        listing,
        hasApplied: applications.some((a) => a.listing_id === id),
      };
    },
    {
      empty: { listing: null, hasApplied: false },
      sample: { listing: MOCK_ADOPTION_LISTINGS.find((l) => l.id === id) ?? null, hasApplied: false },
      deps: [id],
    }
  );

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  const openApplications = () => router.navigate('/adoption/applications' as never);
  // The form stays after sending, to say that it worked
  const blocked =
    isSent && listing
      ? null
      : hasApplied
        ? t('adoption:application.already')
        : listing?.posted_by === user?.id && listing
          ? t('adoption:listing.own')
          : listing?.status !== 'available'
            ? t('adoption:listing.unavailable')
            : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {blocked || !listing ? (
        <View style={{ padding: spacing.lg }}>
          <AppStateView
            title={blocked ?? t('adoption:listing.unavailable')}
            actionTitle={t(hasApplied ? 'adoption:application.myApplications' : 'adoption:browse.title')}
            onAction={hasApplied ? openApplications : () => router.navigate('/adoption' as never)}
          />
        </View>
      ) : (
        <AdoptionApplicationForm
          listing={listing}
          onSubmitApplication={async (payload) => {
            const { error } = await state.save(async (client) => {
              await submitAdoptionApplication(client, user!.id, payload);
              setIsSent(true);
            });
            return { success: !error, error };
          }}
          onViewApplications={openApplications}
          onCancel={() => router.back()}
        />
      )}
    </View>
  );
}
