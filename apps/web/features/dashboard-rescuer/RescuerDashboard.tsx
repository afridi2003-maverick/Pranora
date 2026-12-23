'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';
import { getRescuerProfile, getRescuerTotals, type RescuerProfileRow, type RescuerTotals } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { WorkSection } from '../provider/WorkSection';
import { ActiveCases } from './ActiveCases';
import { AvailabilityForm } from './AvailabilityForm';
import { CaseHistory } from './CaseHistory';
import { OfferList } from './OfferList';
import { SAMPLE_TOTALS } from './sampleData';

/**
 * Everything on the rescuer dashboard below the page title. It has no shell, h1 or main
 * of its own: the page wraps it in DashboardShell and RoleGate.
 */
export function RescuerDashboard() {
  const { t } = useLocale();
  const { roles, isLive } = useSession();
  // Signing in and loading are covered by LoadGate; roles are ready by the time it opens.
  const [, , loadState] = useLiveData<null>(async () => null, { empty: null, sample: null });
  const status = isLive ? roles.find((r) => r.role === 'rescuer')?.status : 'verified';

  return (
    <LoadGate state={loadState}>
      {status === 'verified' ? (
        <RescuerSections />
      ) : (
        <Card className="p-8 text-center space-y-2">
          <p className="font-bold text-content-primary">
            {t(`dash-work:rescuer.role.${status ?? 'none'}.title`)}
          </p>
          <p className="text-content-secondary">{t(`dash-work:rescuer.role.${status ?? 'none'}.text`)}</p>
        </Card>
      )}
    </LoadGate>
  );
}

function RescuerSections() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [version, setVersion] = useState(0);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);

  const [profile, , profileState] = useLiveData<RescuerProfileRow | null>(
    (client) => getRescuerProfile(client, user!.id),
    { empty: null, sample: null }
  );

  return (
    <div className="space-y-10">
      <WorkSection id="rescuer-offers" title={t('dash-work:rescuer.offers.title')}>
        <OfferList version={version} onChanged={handleChanged} />
      </WorkSection>
      <WorkSection id="rescuer-active" title={t('dash-work:rescuer.active.title')}>
        <ActiveCases version={version} />
      </WorkSection>
      <WorkSection id="rescuer-availability" title={t('dash-work:rescuer.availability.title')}>
        <LoadGate state={profileState}>
          <AvailabilityForm profile={profile} />
        </LoadGate>
      </WorkSection>
      <WorkSection id="rescuer-history" title={t('dash-work:rescuer.history.title')}>
        <Totals version={version} />
        <CaseHistory version={version} />
      </WorkSection>
      <WorkSection id="rescuer-more" title={t('dash-work:rescuer.more')}>
        <Link
          href={`/${locale}/rescue/lost-found`}
          className="flex items-center min-h-[56px] px-5 rounded-2xl border border-stroke-subtle bg-app-card text-content-primary font-semibold hover:bg-app-tinted"
        >
          {t('dash-work:rescuer.links.lostFound')}
        </Link>
      </WorkSection>
    </div>
  );
}

function Totals({ version }: { version: number }) {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [totals, , loadState] = useLiveData<RescuerTotals | null>(
    (client) => getRescuerTotals(client, user!.id),
    { empty: null, sample: SAMPLE_TOTALS, deps: [version] }
  );

  return (
    <LoadGate state={loadState}>
      {totals && (
        <dl className="grid grid-cols-3 gap-3">
          {(['active', 'finished', 'declined'] as const).map((key) => (
            <Card key={key} className="p-3 sm:p-4">
              <dt className="text-sm text-content-secondary">{t(`dash-work:rescuer.totals.${key}`)}</dt>
              <dd className="text-2xl font-bold text-content-primary">{formatNumber(totals[key], locale)}</dd>
            </Card>
          ))}
        </dl>
      )}
    </LoadGate>
  );
}
