'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { CheckCircle2, LifeBuoy, X } from '@pranora/ui';
import { getRescuerTotals, type RescuerTotals } from '@pranora/api';
import { DashboardSection, SeeAllLink, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoRescuerTotals } from '../../lib/demoWork';
import { ActiveCases } from './ActiveCases';
import { OfferList } from './OfferList';
import { RescuerPage } from './RescuerPage';

const TOTAL_ICONS = { active: LifeBuoy, finished: CheckCircle2, declined: X };

/** The rescuer's overview: the numbers in one row, cases being worked on, then new ones. */
export function RescuerDashboard() {
  const { t, locale } = useLocale();
  return (
    <RescuerPage title={t('dash-work:rescuer.title')} text={t('dash-work:rescuer.help')}>
      {({ version, onChanged }) => (
        <div className="space-y-8">
          <Totals version={version} />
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:first-child]:col-span-2 sm:[&>:first-child]:col-span-1">
            {(['active', 'finished', 'declined'] as const).map((key) => (
              <StatCard
                key={key}
                label={t(`dash-work:rescuer.totals.${key}`)}
                value={totals[key]}
                icon={TOTAL_ICONS[key]}
              />
            ))}
          </div>
        )}
      </LoadGate>
    </DashboardSection>
  );
}
