'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { EmptyState, FilterTabs } from '../../components/dashboard';
import { DoctorPage } from './DoctorPage';
import { OnlineConsultList } from './OnlineConsultList';
import { VisitList } from './VisitList';
import { OFFLINE_TYPES } from './visitTypes';

const KINDS = ['online', 'offline'] as const;

/** Everyone the doctor has seen. Online visits show the prescription written during the call. */
export function DoctorPatients() {
  const { t } = useLocale();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('online');

  return (
    <DoctorPage
      title={t('dash-work:doctor.links.patients')}
      text={t('dash-work:doctor.patientsPage.text')}
    >
      {(context) => (
        <div className="space-y-4">
          <FilterTabs
            label={t('dash-work:doctor.onlinePage.filter')}
            value={kind}
            onChange={setKind}
            options={KINDS.map((value) => ({
              value,
              label: t(`dash-work:doctor.patientsPage.${value}`),
            }))}
          />
          {kind === 'offline' ? (
            <VisitList
              {...context}
              query={{ statuses: ['completed'], types: OFFLINE_TYPES, latestFirst: true }}
              emptyText={t('dash-work:doctor.offlinePage.empty.history')}
            />
          ) : context.workplace.vetId ? (
            <OnlineConsultList
              {...context}
              vetId={context.workplace.vetId}
              query={{ statuses: ['completed'] }}
              emptyText={t('dash-work:doctor.onlinePage.empty.history')}
            />
          ) : (
            <EmptyState title={t('dash-work:doctor.onlinePage.noConsults')} />
          )}
        </div>
      )}
    </DoctorPage>
  );
}
