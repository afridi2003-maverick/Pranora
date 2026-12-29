import React from 'react';
import { useRouter } from 'expo-router';
import { getModerationQueueCount, getPendingVerificationCount, getUrgentRescueQueueCount } from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppListTile, type AppIconName } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { Page } from '../payments/kit';

const PAGES: { id: string; icon: AppIconName }[] = [
  { id: 'verifications', icon: 'shield' },
  { id: 'rescue-queue', icon: 'emergency' },
  { id: 'moderation', icon: 'flag' },
  { id: 'refunds', icon: 'undo' },
  { id: 'payouts', icon: 'wallet' },
  { id: 'audit', icon: 'history' },
];

/** The admin's start page: the work lists, with how much is waiting in each. */
export function AdminHome() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [counts, state] = useLiveData<Record<string, number>>(
    async (client) => {
      const [verifications, rescues, moderation] = await Promise.all([
        getPendingVerificationCount(client),
        getUrgentRescueQueueCount(client),
        getModerationQueueCount(client),
      ]);
      return { verifications, 'rescue-queue': rescues, moderation: moderation.open };
    },
    { empty: {}, sample: {} }
  );

  return (
    <LoadGate state={state}>
      <Page title={t('dash-admin:title')} subtitle={t('dash-admin:subtitle')}>
        {PAGES.map(({ id, icon }) => (
          <AppListTile
            key={id}
            icon={icon}
            title={t(`dash-admin:nav.${id}`)}
            badge={counts[id] ? formatNumber(counts[id], locale) : undefined}
            badgeTone="danger"
            onPress={() => router.push(`/admin/${id}` as never)}
          />
        ))}
      </Page>
    </LoadGate>
  );
}
