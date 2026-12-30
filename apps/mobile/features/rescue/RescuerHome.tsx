import React from 'react';
import { useRouter } from 'expo-router';
import { getRescuerTotals, type RescuerTotals } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { StatGrid } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, AppTileGrid, type AppIconName } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { ActiveCases } from './ActiveCases';
import { OfferList } from './OfferList';
import { RescuerPage } from './RescuerPage';

const TOTALS: { key: keyof RescuerTotals; icon: AppIconName; wide?: boolean }[] = [
  { key: 'active', icon: 'rescue', wide: true },
  { key: 'finished', icon: 'done' },
  { key: 'declined', icon: 'close' },
];

const LINKS: { key: string; icon: AppIconName; route: string }[] = [
  { key: 'cases', icon: 'rescue', route: '/rescue/assignments' },
  { key: 'availability', icon: 'clock', route: '/rescue/availability' },
  { key: 'lostFound', icon: 'search', route: '/rescue/lost-found' },
  { key: 'report', icon: 'plus', route: '/rescue/report' },
];

/** The rescuer's Home: the numbers, cases being worked on, then new ones. */
export function RescuerHome() {
  const { t } = useLocale();
  const router = useRouter();
  const text = (key: string) => t(`dash-work:rescuer.${key}`);
  const go = (route: string) => () => router.navigate(route as never);
  return (
    <RescuerPage title={text('title')} text={text('help')}>
      {({ version, onChanged }) => (
        <>
          <Totals version={version} />
          <AppSection
            title={text('active.title')}
            actionTitle={t('dash-work:common.seeAll')}
            onAction={go('/rescue/assignments')}
          >
            <ActiveCases version={version} />
          </AppSection>
          <AppSection title={text('offers.title')}>
            <OfferList version={version} onChanged={onChanged} />
          </AppSection>
          <AppSection title={t('dash-core:menu.manage')}>
            <AppTileGrid
              items={LINKS.map(({ key, icon, route }) => ({
                key,
                icon,
                title: text(`links.${key}`),
                onPress: go(route),
              }))}
            />
          </AppSection>
        </>
      )}
    </RescuerPage>
  );
}

function Totals({ version }: { version: number }) {
  const { t } = useLocale();
  const { user } = useSession();
  const [totals, state] = useLiveData<RescuerTotals | null>(
    (client) => getRescuerTotals(client, user!.id),
    { empty: null, sample: null, deps: [version] }
  );
  return (
    <AppSection title={t('dash-work:rescuer.totals.title')}>
      <LoadGate state={state}>
        {totals && (
          <StatGrid
            stats={TOTALS.map(({ key, ...look }) => ({
              ...look,
              key,
              label: t(`dash-work:rescuer.totals.${key}`),
              value: totals[key],
            }))}
          />
        )}
      </LoadGate>
    </AppSection>
  );
}
