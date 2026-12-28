import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  checkAdoptionListerEligibility,
  createAdoptionListing,
  getEligiblePetsForAdoption,
  type EligiblePetItem,
  type ListerEligibilityResult,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { CreateAdoptionListingForm, MOCK_ELIGIBLE_PETS } from '../../features/adoption';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { isPhotoError, photosToSend } from '../../lib/photos';
import { useTheme } from '../../theme/ThemeProvider';

interface CreateData {
  lister: ListerEligibilityResult | null;
  pets: EligiblePetItem[];
}

export default function CreateAdoptionListingScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const { user } = useSession();

  const [{ lister, pets }, state] = useLiveData<CreateData>(
    async (client) => {
      const lister = await checkAdoptionListerEligibility(client, user!.id);
      const pets = lister.isEligible
        ? await getEligiblePetsForAdoption(client, user!.id, lister.shelterId)
        : [];
      return { lister, pets };
    },
    {
      empty: { lister: null, pets: [] },
      sample: { lister: { isEligible: true, role: 'shelter', status: 'verified' }, pets: MOCK_ELIGIBLE_PETS },
    }
  );

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  if (!lister?.isEligible || pets.length === 0) {
    return (
      <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.bg }}>
        {lister?.isEligible ? (
          <AppStateView
            title={t('adoption:create.noPets')}
            actionTitle={t('adoption:create.addPet')}
            onAction={() => router.navigate('/pets' as never)}
          />
        ) : (
          <AppStateView
            title={t(lister?.status === 'pending' ? 'adoption:create.pending' : 'adoption:create.notApproved')}
          />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <CreateAdoptionListingForm
        userRole={lister.role ?? 'adoption_lister'}
        shelterId={lister.shelterId}
        pets={pets}
        onSubmitListing={async (payload) => {
          const { error } = await state.save(
            async (client) => {
              await createAdoptionListing(client, user!.id, { ...payload, photos: photosToSend(payload.photos) });
            },
            (cause) => t(isPhotoError(cause) ? 'common:photo.notSent' : 'common:load.actionFailed')
          );
          return { success: !error, error };
        }}
        onCancel={() => router.back()}
      />
    </View>
  );
}
