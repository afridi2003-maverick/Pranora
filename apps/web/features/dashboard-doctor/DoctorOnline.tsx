'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { DoctorConsultQuery } from '@pranora/api';
import { EmptyState, FilterTabs } from '../../components/dashboard';
import { DoctorPage } from './DoctorPage';
import { OnlineConsultList } from './OnlineConsultList';
import { OnlineOffNotice } from './OnlineOffNotice';

const TABS = ['requests', 'appointments', 'history'] as const;
type Tab = (typeof TABS)[number];

const CONSULTS: Record<Tab, DoctorConsultQuery> = {
  requests: { statuses: ['pending_payment'], soonestFirst: true },
  appointments: { statuses: ['confirmed', 'in_call'], soonestFirst: true },
  history: { statuses: ['completed'], withAbsent: true },
};
/** A request moves to the appointments when the doctor accepts it, and to the history once it is finished or the owner did not come. */
export function DoctorOnline() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>('requests');

  return (
    <DoctorPage
      title={t('dash-work:doctor.onlinePage.title')}
      text={t('dash-work:doctor.onlinePage.text')}
    >
      {(context) => (
        <>
          <FilterTabs
            label={t('dash-work:doctor.onlinePage.filter')}
            value={tab}
            onChange={setTab}
            options={TABS.map((value) => ({
              value,
              label: t(`dash-work:doctor.onlinePage.tabs.${value}`),
            }))}
          />
          {context.workplace.vetId ? (
            <>
              <OnlineOffNotice />
              <OnlineConsultList
                key={tab}
                {...context}
                vetId={context.workplace.vetId}
                query={CONSULTS[tab]}
                emptyText={t(`dash-work:doctor.onlinePage.empty.${tab}`)}
              />
            </>
          ) : (
            <EmptyState title={t('dash-work:doctor.onlinePage.noConsults')} />
          )}
        </>
      )}
    </DoctorPage>
  );
}
