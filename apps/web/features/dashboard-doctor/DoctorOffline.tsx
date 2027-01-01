'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { DoctorVisitQuery } from '@pranora/api';
import { FilterTabs } from '../../components/dashboard';
import { ClinicInfo } from './ClinicInfo';
import { DoctorPage } from './DoctorPage';
import { VisitList } from './VisitList';
import { OFFLINE_TYPES } from './visitTypes';

const TABS = ['requests', 'appointments', 'history'] as const;
type Tab = (typeof TABS)[number];

const VISITS: Record<Tab, DoctorVisitQuery> = {
  requests: { statuses: ['pending'] },
  appointments: { statuses: ['confirmed', 'in_progress'] },
  history: { statuses: ['completed', 'no_show'], latestFirst: true },
};

/** The clinic, and everyone who wants to bring a pet there. Requests move on as on the online page. */
export function DoctorOffline() {
  const { t } = useLocale();
  const [tab, setTab] = useState<Tab>('requests');

  return (
    <DoctorPage
      title={t('dash-work:doctor.offlinePage.title')}
      text={t('dash-work:doctor.offlinePage.text')}
    >
      {(context) => (
        <div className="space-y-4">
          <ClinicInfo workplace={context.workplace} />
          <FilterTabs
            label={t('dash-work:doctor.offlinePage.filter')}
            value={tab}
            onChange={setTab}
            options={TABS.map((value) => ({
              value,
              label: t(`dash-work:doctor.onlinePage.tabs.${value}`),
            }))}
          />
          <VisitList
            key={tab}
            {...context}
            query={{ ...VISITS[tab], types: OFFLINE_TYPES }}
            emptyText={t(`dash-work:doctor.offlinePage.empty.${tab}`)}
          />
        </div>
      )}
    </DoctorPage>
  );
}
