import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  getMyAssignmentsWithReports,
  getRescuerProfile,
  isOpenCase,
  respondToAssignment,
  upsertRescuerProfile,
  type RescueAssignmentWithReport,
  type RescuerProfileRow,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import {
  MOCK_ASSIGNMENTS,
  RescuerCasesList,
  RescuerProfileCard,
  RescuerTotals,
} from '../../features/rescue';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';

interface RescuerWork {
  assignments: RescueAssignmentWithReport[];
  profile: RescuerProfileRow | null;
}

export default function RescuerAssignmentsScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const { supabase, user, roles } = useSession();
  const isRescuer = !supabase || roles.some((r) => r.role === 'rescuer' && r.status === 'verified');

  const [work, state] = useLiveData<RescuerWork>(
    async (client) => {
      if (!isRescuer) return { assignments: [], profile: null };
      const [assignments, profile] = await Promise.all([
        getMyAssignmentsWithReports(client, user!.id),
        getRescuerProfile(client, user!.id),
      ]);
      return {
        // An offer of a closed case can no longer be answered
        assignments: assignments.filter((a) => a.assignment.status !== 'offered' || isOpenCase(a.rescueCase.status)),
        profile,
      };
    },
    {
      empty: { assignments: [], profile: null },
      sample: { assignments: MOCK_ASSIGNMENTS, profile: null },
      deps: [isRescuer],
    }
  );

  const respond = (assignmentId: string, accept: boolean, declineReason?: string) =>
    state.save(
      async (client) => {
        await respondToAssignment(client, assignmentId, accept, declineReason);
      },
      () => t('dash-work:rescuer.offers.failed')
    );

  return (
    <LoadGate state={state}>
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      >
        {isRescuer ? (
          <>
            <View style={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={{ ...typography.h2, color: colors.text }}>
                {t('dash-work:rescuer.casesPage.title')}
              </Text>
              <Text style={{ ...typography.body, color: colors.textMuted }}>
                {t('dash-work:rescuer.casesPage.text')}
              </Text>
            </View>
            <RescuerTotals />
            <RescuerCasesList
              items={work.assignments}
              onRespond={respond}
              onViewCase={(caseId) => router.push(`/rescue/cases/${caseId}` as never)}
            />
            <Text accessibilityRole="header" style={{ ...typography.h2, color: colors.text }}>
              {t('dash-work:rescuer.availability.title')}
            </Text>
            <RescuerProfileCard
              profile={work.profile}
              onSave={(change) =>
                state.save(async (client) => {
                  await upsertRescuerProfile(client, { userId: user!.id, ...change });
                })
              }
            />
          </>
        ) : (
          <AppStateView title={t('rescue:rescuer.notRescuer')} />
        )}
      </ScrollView>
    </LoadGate>
  );
}
