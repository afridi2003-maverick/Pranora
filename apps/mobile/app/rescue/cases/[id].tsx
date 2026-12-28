import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  addRescueCaseUpdate,
  assignRescuer,
  closeRescueCase,
  findNearbyRescuers,
  findPotentialDuplicateReports,
  getRescueCaseUpdates,
  getRescueCaseWithReport,
  mergeAnimalReports,
  type PotentialDuplicateReport,
  type TypedSupabaseClient,
} from '@pranora/api';
import { LoadGate } from '../../../components/LoadGate';
import { AppButton, AppStateView } from '../../../components/ui';
import {
  AssignRescuerModal,
  MOCK_CASE_DETAILS,
  RescueCaseDetails,
  type RescueCaseFullDetails,
} from '../../../features/rescue';
import { useLiveData } from '../../../hooks/useLiveData';
import { useSession } from '../../../hooks/useSession';
import { isPhotoError, photosToSend } from '../../../lib/photos';
import { useTheme } from '../../../theme/ThemeProvider';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DISPATCHERS = ['shelter', 'admin', 'superadmin'];

interface CaseData {
  details: RescueCaseFullDetails;
  duplicates: PotentialDuplicateReport[];
}

export default function RescueCaseScreen() {
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const { supabase, user, roles } = useSession();
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const canDispatch = roles.some((r) => DISPATCHERS.includes(r.role) && r.status === 'verified');

  const [data, state] = useLiveData<CaseData | null>(
    async (client) => {
      const found = UUID.test(id) ? await getRescueCaseWithReport(client, id) : null;
      if (!found) return null;
      const [updates, duplicates] = await Promise.all([
        getRescueCaseUpdates(client, id),
        canDispatch ? findPotentialDuplicateReports(client, found.report.id) : [],
      ]);
      return { details: { ...found, updates }, duplicates };
    },
    {
      empty: null,
      sample: MOCK_CASE_DETAILS[id] ? { details: MOCK_CASE_DETAILS[id], duplicates: [] } : null,
      deps: [id, canDispatch],
    }
  );

  const save = async (change: (client: TypedSupabaseClient) => Promise<unknown>) => {
    const { error } = await state.save(
      async (client) => {
        await change(client);
      },
      (cause) => t(isPhotoError(cause) ? 'common:photo.notSent' : 'common:load.actionFailed')
    );
    return { success: !error, error };
  };

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;
  if (!data) {
    return (
      <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.bg }}>
        <AppStateView title={t('rescue:case.notFound')} />
      </View>
    );
  }

  const { rescueCase, report } = data.details;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {canDispatch && ['under_review', 'assigned'].includes(rescueCase.status) && (
        <View style={{ padding: spacing.lg }}>
          <AppButton title={t('rescue:case.assign')} onPress={() => setIsAssignOpen(true)} />
        </View>
      )}
      <RescueCaseDetails
        details={data.details}
        canDispatch={canDispatch}
        duplicates={data.duplicates}
        onAddUpdate={(note, photos) =>
          save((client) =>
            addRescueCaseUpdate(client, user!.id, { case_id: id, note, photos: photosToSend(photos) })
          )
        }
        onCloseCase={(outcome, note) => save((client) => closeRescueCase(client, id, outcome, note))}
        onMergeDuplicate={(duplicateId, targetId) =>
          save((client) => mergeAnimalReports(client, duplicateId, targetId))
        }
      />
      {canDispatch && (
        <AssignRescuerModal
          visible={isAssignOpen}
          onClose={() => setIsAssignOpen(false)}
          caseId={id}
          reportSpecies={report.species}
          reportArea={report.area_text ?? undefined}
          lat={report.lat ?? undefined}
          lng={report.lng ?? undefined}
          onAssign={(caseId, rescuerId) => save((client) => assignRescuer(client, caseId, rescuerId))}
          onFindNearby={async (params) => (supabase ? findNearbyRescuers(supabase, params) : [])}
        />
      )}
    </View>
  );
}
