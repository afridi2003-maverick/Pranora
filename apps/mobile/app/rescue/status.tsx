import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { getMyReportStatus, type MyReportStatusResponse } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { MyReports, ReportStatusTracker } from '../../features/rescue';
import { useLiveData } from '../../hooks/useLiveData';
import { useTheme } from '../../theme/ThemeProvider';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** All of the person's reports, or the progress of one of them. */
export default function RescueStatusScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>{id ? <OneReport id={id} /> : <MyReports />}</View>;
}

function OneReport({ id }: { id: string }) {
  const { t } = useLocale();
  const { spacing } = useTheme();
  const router = useRouter();
  const [report, state] = useLiveData<MyReportStatusResponse | null>(
    async (client) => (UUID.test(id) ? getMyReportStatus(client, id) : null),
    { empty: null, sample: null, deps: [id] }
  );

  return (
    <LoadGate state={state}>
      {report ? (
        <ReportStatusTracker report={report} onRefresh={state.refresh} isRefreshing={state.refreshing} />
      ) : (
        <View style={{ padding: spacing.lg }}>
          <AppStateView
            title={t('rescue:report.notFound')}
            actionTitle={t('dash-consumer:links.reports')}
            onAction={() => router.replace('/rescue/status' as never)}
          />
        </View>
      )}
    </LoadGate>
  );
}
