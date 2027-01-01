'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { DoctorVisitQuery } from '@pranora/api';
import { FilterTabs } from '../../components/dashboard';
import { ClinicInfo } from './ClinicInfo';
import { DoctorPage } from './DoctorPage';
import { VisitList } from './VisitList';
import { DAY_MS, OFFLINE_TYPES } from './visitTypes';

const TABS = ['requests', 'today', 'upcoming', 'done'] as const;

/** The clinic, and everyone who wants to bring a pet there. */
export function DoctorOffline() {
  const { t } = useLocale();
  const [tab, setTab] = useState<(typeof TABS)[number]>('requests');

  return (
    <DoctorPage
      title={t('dash-work:doctor.offlinePage.title')}
      text={t('dash-work:doctor.offlinePage.text')}
    >
      {(context) => {
        const from = context.today.toISOString();
        const tomorrow = new Date(context.today.getTime() + DAY_MS).toISOString();
        const queries: Record<(typeof TABS)[number], DoctorVisitQuery> = {
          requests: { statuses: ['pending'] },
          today: {
            statuses: ['confirmed', 'in_progress', 'completed', 'no_show'],
            from,
            to: tomorrow,
            pageSize: 50,
          },
          upcoming: { statuses: ['confirmed'], from: tomorrow },
          done: { statuses: ['completed', 'no_show'], latestFirst: true },
        };
        return (
          <div className="space-y-4">
            <ClinicInfo workplace={context.workplace} />
            <FilterTabs
              label={t('dash-work:doctor.offlinePage.filter')}
              value={tab}
              onChange={setTab}
              options={TABS.map((value) => ({
                value,
                label: t(`dash-work:doctor.tabs.${value}`),
              }))}
            />
            <VisitList
              key={tab}
              {...context}
              showQueue={tab === 'today'}
              query={{ ...queries[tab], types: OFFLINE_TYPES }}
              emptyText={t(`dash-work:doctor.offlinePage.empty.${tab}`)}
            />
          </div>
        );
      }}
    </DoctorPage>
  );
}
