import React from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { useCanUseAssistant } from '../../hooks/useDashboardAccess';
import { useOfflineAi } from '../../hooks/useOfflineAi';
import { Btn } from '../payments/kit';

/** Opens the assistant when a model is on the phone. Works without internet and without a session. */
export function OfflineAiLink() {
  const router = useRouter();
  const { t } = useLocale();
  const { activeModel } = useOfflineAi();
  const canUseAssistant = useCanUseAssistant();
  if (!activeModel || !canUseAssistant) return null;
  return <Btn kind="secondary" label={t('ai:offline.open')} onPress={() => router.navigate('/assistant' as never)} />;
}
