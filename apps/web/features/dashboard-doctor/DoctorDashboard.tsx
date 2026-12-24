'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { CalendarCheck, CheckCircle2, ClipboardList, Video } from '@pranora/ui';
import { listDoctorVisits, type DoctorVisitQuery } from '@pranora/api';
import { DashboardSection, SeeAllLink, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { demoVisits } from '../../lib/demoWork';
import { DoctorPage, type DoctorPageContext } from './DoctorPage';
import { VisitList } from './VisitList';

const DAY_MS = 24 * 60 * 60_000;

/** The doctor's overview: the numbers in one row, requests waiting, then today's visits. */
export function DoctorDashboard() {
  const { t, locale } = useLocale();

  return (
    <DoctorPage title={t('dash-work:doctor.title')} text={t('dash-work:doctor.help')}>
      {(context) => {
        const day: DoctorVisitQuery = {
          statuses: ['confirmed', 'in_progress', 'completed', 'no_show'],
          from: context.today.toISOString(),
          to: new Date(context.today.getTime() + DAY_MS).toISOString(),
        };
        return (
          <div className="space-y-8">
            <Totals {...context} day={day} />
            <DashboardSection
              title={t('dash-work:doctor.requests')}
              action={
                <SeeAllLink
                  href={`/${locale}/provider/bookings`}
                  section={t('dash-work:doctor.requests')}
                />
              }
            >
              <VisitList
                {...context}
                query={{ statuses: ['pending'] }}
                emptyText={t('dash-work:doctor.empty.requests')}
              />
            </DashboardSection>
            <DashboardSection title={t('dash-work:doctor.today')}>
              <VisitList
                {...context}
                showQueue
                query={{ ...day, pageSize: 50 }}
                emptyText={t('dash-work:doctor.empty.today')}
              />
            </DashboardSection>
          </div>
        );
      }}
    </DoctorPage>
  );
}

const COUNT_LIMIT = 100;

function Totals({ workplace, today, version, day }: DoctorPageContext & { day: DoctorVisitQuery }) {
  const { t, locale } = useLocale();
  const queries: DoctorVisitQuery[] = [
    { statuses: ['pending'] },
    day,
    { ...day, statuses: ['completed'] },
    {
      statuses: ['confirmed', 'in_progress'],
      types: ['online'],
      from: today.toISOString(),
    },
  ].map((query) => ({ ...query, pageSize: COUNT_LIMIT }) as DoctorVisitQuery);
  const [counts, , loadState] = useLiveData<(number | string)[]>(
    async (client) => {
      const pages = await Promise.all(queries.map((q) => listDoctorVisits(client, workplace, q)));
      return pages.map((page) => (page.hasMore ? `${COUNT_LIMIT}+` : page.items.length));
    },
    {
      empty: [],
      sample: () => queries.map((query) => demoVisits(query).items.length),
      deps: [workplace, version],
    }
  );
  const icons = [ClipboardList, CalendarCheck, CheckCircle2, Video];
  const links = ['provider/bookings', undefined, undefined, 'dashboard/doctor/online'];

  return (
    <DashboardSection title={t('dash-work:doctor.totals.title')}>
      <LoadGate state={loadState}>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {(['requests', 'today', 'done', 'online'] as const).map((key, index) => (
            <StatCard
              key={key}
              label={t(`dash-work:doctor.totals.${key}`)}
              value={counts[index] ?? null}
              icon={icons[index]}
              href={links[index] && `/${locale}/${links[index]}`}
              tone={key === 'requests' && counts[index] !== 0 ? 'warning' : 'default'}
            />
          ))}
        </div>
      </LoadGate>
    </DashboardSection>
  );
}
