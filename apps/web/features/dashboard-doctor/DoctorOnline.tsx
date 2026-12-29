'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { EmptyState, FilterTabs } from '../../components/dashboard';
import { DoctorPage } from './DoctorPage';
import { OnlineConsultList } from './OnlineConsultList';
import { OnlineOffNotice } from './OnlineOffNotice';
import { VisitList } from './VisitList';

/** Video visits, and consultations booked online with this vet. */
export function DoctorOnline() {
  const { t } = useLocale();
  const [show, setShow] = useState<'visits' | 'consults'>('consults');

  return (
    <DoctorPage
      title={t('dash-work:doctor.onlinePage.title')}
      text={t('dash-work:doctor.onlinePage.text')}
    >
      {(context) => (
        <>
          <FilterTabs
            label={t('dash-work:doctor.onlinePage.filter')}
            value={show}
            onChange={setShow}
            options={(['consults', 'visits'] as const).map((value) => ({
              value,
              label: t(`dash-work:doctor.onlinePage.${value}`),
            }))}
          />
          {show === 'visits' ? (
            <VisitList
              {...context}
              query={{
                statuses: ['confirmed', 'in_progress'],
                types: ['online'],
                from: context.today.toISOString(),
              }}
              emptyText={t('dash-work:doctor.empty.online')}
            />
          ) : context.workplace.vetId ? (
            <>
              <OnlineOffNotice />
              <OnlineConsultList vetId={context.workplace.vetId} />
            </>
          ) : (
            <EmptyState title={t('dash-work:doctor.onlinePage.noConsults')} />
          )}
        </>
      )}
    </DoctorPage>
  );
}
