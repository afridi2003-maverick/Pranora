'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { FilterTabs, PageHeading } from '../../components/dashboard';
import { AcceptedCases } from './AcceptedCases';
import { WaitingReports } from './WaitingReports';

/** Rescue reports to decide on, and what became of the accepted ones. */
export function RescueQueue() {
  const { t } = useLocale();
  const [view, setView] = useState<'queue' | 'accepted'>('queue');
  return (
    <>
      <PageHeading title={t('dash-admin:nav.rescue-queue')} text={t('dash-admin:rescue.text')} />
      <FilterTabs
        label={t('dash-admin:rescue.view')}
        value={view}
        onChange={setView}
        options={(['queue', 'accepted'] as const).map((value) => ({
          value,
          label: t(`dash-admin:rescue.${value}`),
        }))}
      />
      {/* Each opens with fresh data, so a case accepted a moment ago is there */}
      {view === 'queue' ? <WaitingReports /> : <AcceptedCases />}
    </>
  );
}
