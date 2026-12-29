import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AppScreen, AppStateView } from '../../components/ui';
import type { CallRoomScreen } from '../../features/calls/CallRoomScreen';
import { readCallTarget } from '../../features/calls/target';
import { isCallSupported } from '../../lib/activeCall';

// Loaded only where the call library exists: without it, importing the screen stops the whole app
const Room: typeof CallRoomScreen | null = isCallSupported
  ? require('../../features/calls/CallRoomScreen').CallRoomScreen
  : null;

export default function CallRoomRoute() {
  const { t } = useLocale();
  const router = useRouter();
  const target = readCallTarget(useLocalSearchParams<{ consult?: string; booking?: string }>());

  if (Room && target) return <Room key={JSON.stringify(target)} target={target} />;
  return (
    <AppScreen>
      <AppStateView
        icon="video"
        title={t(target ? 'calls:app.unsupported' : 'calls:room.notFound')}
        actionTitle={t('calls:room.back')}
        onAction={() => router.navigate('/online-consult' as never)}
      />
    </AppScreen>
  );
}
