'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { getRescuerTotals, type RescuerTotals } from '@pranora/api';
import { DashboardSection, SeeAllLink, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoRescuerTotals } from '../../lib/demoWork';
import { ActiveCases } from './ActiveCases';
import { OfferList } from './OfferList';
import { RescuerPage } from './RescuerPage';

/** The rescuer's overview: cases being worked on, critical first, then new ones, then the numbers. */
export function RescuerDashboard() {
  const { t, locale } = useLocale();
  return (
    <RescuerPage title={t('dash-work:rescuer.title')} text={t('dash-work:rescuer.help')}>
      {({ version, onChanged }) => (
        <div className="space-y-8">
          <DashboardSection
            title={t('dash-work:rescuer.active.title')}
            action={
              <SeeAllLink
                href={`/${locale}/rescue/assignments`}
                section={t('dash-work:rescuer.active.title')}
              />
            }
          >
            <ActiveCases version={version} />
          </DashboardSection>
          <DashboardSection title={t('dash-work:rescuer.offers.title')}>
            <OfferList version={version} onChanged={onChanged} />
          </DashboardSection>
          <Totals version={version} />
        </div>
      )}
    </RescuerPage>
  );
}

function Totals({ version }: { version: number }) {
  const { t } = useLocale();
  const { user } = useSession();
  const [totals, , loadState] = useLiveData<RescuerTotals | null>(
    (client) => getRescuerTotals(client, user!.id),
    { empty: null, sample: demoRescuerTotals, deps: [version] }
  );

  return (
    <DashboardSection title={t('dash-work:rescuer.totals.title')}>
      <LoadGate state={loadState}>
        {totals && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {(['active', 'finished', 'declined'] as const).map((key) => (
              <StatCard
                key={key}
                label={t(`dash-work:rescuer.totals.${key}`)}
                value={totals[key]}
              />
            ))}
          </div>
        )}
      </LoadGate>
    </DashboardSection>
  );
}
