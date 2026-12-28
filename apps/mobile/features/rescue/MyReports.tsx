import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { getMyReports, type AnimalReportRow } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppButton, AppCard, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';
import { MOCK_CASE_DETAILS } from './caseDetailMockData';

/** Every report this person sent; each one opens its progress. */
export function MyReports() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const [reports, state] = useLiveData<AnimalReportRow[]>((client) => getMyReports(client, user!.id), {
    empty: [],
    sample: Object.values(MOCK_CASE_DETAILS).map((sample) => sample.report),
  });

  return (
    <LoadGate state={state}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        {reports.length === 0 && <AppStateView icon="paw" title={t('dash-consumer:reports.empty')} />}
        {reports.map((report) => (
          <AppCard key={report.id} onPress={() => router.push(`/rescue/status?id=${report.id}` as never)}>
            <View style={{ gap: spacing.xs }}>
              <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>
                {t(`rescue:report.types.${report.kind}`)} · {t(`pets:species.${report.species}`)}
              </Text>
              <Text style={{ ...typography.body, color: colors.accent }}>
                {t(`dash-consumer:reports.status.${report.status}`)}
              </Text>
              <Text style={{ ...typography.body, color: colors.textMuted }}>
                {formatDateTime(report.created_at, locale)}
              </Text>
            </View>
          </AppCard>
        ))}
        <AppButton
          title={t('rescue:report.title')}
          variant="outline"
          onPress={() => router.push('/rescue/report' as never)}
        />
      </ScrollView>
    </LoadGate>
  );
}
