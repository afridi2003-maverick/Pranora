import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import type { LiveState } from '../hooks/useLiveData';
import { useTheme } from '../theme/ThemeProvider';
import { AppCardSkeleton, AppStateView } from './ui';

interface LoadGateProps {
  state: Pick<LiveState, 'status' | 'retry'>;
  /** For screens about a pet: asks for one when the person has none yet. */
  needsPet?: { hasPet: boolean };
  children: React.ReactNode;
}

/** Shows a loading or error message until the data is ready. */
export function LoadGate({ state, needsPet, children }: LoadGateProps) {
  const { t } = useLocale();
  const { colors, spacing } = useTheme();
  const router = useRouter();

  if (state.status === 'ready' && (!needsPet || needsPet.hasPet)) return <>{children}</>;

  return (
    <View style={{ flex: 1, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg }}>
      {state.status === 'loading' ? (
        <View accessible accessibilityLabel={t('common:load.loading')} style={{ gap: spacing.md }}>
          <AppCardSkeleton />
          <AppCardSkeleton />
        </View>
      ) : state.status === 'error' ? (
        <AppStateView
          tone="error"
          title={t('common:load.failed')}
          actionTitle={t('common:load.retry')}
          onAction={state.retry}
        />
      ) : (
        <AppStateView
          icon="paw"
          title={t('pets:noPets')}
          description={t('pets:noPetsDesc')}
          actionTitle={t('pets:add')}
          onAction={() => router.navigate('/pets' as never)}
        />
      )}
    </View>
  );
}
