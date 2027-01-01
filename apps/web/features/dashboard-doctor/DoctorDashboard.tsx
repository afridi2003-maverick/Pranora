'use client';

import React from 'react';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Banknote, CalendarCheck, CheckCircle2, Hospital, Video } from '@pranora/ui';
import {
  listDoctorOnlineConsults,
  listDoctorPayments,
  listDoctorVisits,
  receivedTotal,
  type DoctorConsultQuery,
  type DoctorPaymentQuery,
  type DoctorVisitQuery,
  type Page,
} from '@pranora/api';
import { DashboardSection, EmptyState, SeeAllLink, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { demoConsults, demoPayments, demoVisits } from '../../lib/demoWork';
import { DoctorPage, type DoctorPageContext } from './DoctorPage';
import { OnlineConsultList } from './OnlineConsultList';
import { PaymentList } from './PaymentList';
import { TodayHours } from './TodayHours';
import { VisitList } from './VisitList';
import { DAY_MS, OFFLINE_TYPES } from './visitTypes';

const PREVIEW = 3;

/** The doctor's whole day on one page: numbers, hours, requests, today's patients and payments. */
export function DoctorDashboard() {
  const { t, locale } = useLocale();

  return (
    <DoctorPage title={t('dash-work:doctor.title')} text={t('dash-work:doctor.help')}>
      {(context) => {
        const day = {
          from: context.today.toISOString(),
          to: new Date(context.today.getTime() + DAY_MS).toISOString(),
        };
        const { vetId } = context.workplace;
        const seeAll = (path: string, section: string) => (
          <SeeAllLink href={`/${locale}/${path}`} section={section} />
        );
        return (
          <div className="space-y-8">
            <div className="space-y-3">
              <Totals {...context} day={day} />
              <TodayHours {...context} />
            </div>

            <div className="grid items-start gap-8 2xl:grid-cols-2">
              {vetId && (
                <DashboardSection
                  title={t('dash-work:doctor.onlineRequests')}
                  action={seeAll('dashboard/doctor/online', t('dash-work:doctor.onlineRequests'))}
                >
                  <OnlineConsultList
                    {...context}
                    vetId={vetId}
                    query={{ statuses: ['pending_payment'], soonestFirst: true, pageSize: PREVIEW }}
                    emptyText={t('dash-work:doctor.onlinePage.empty.requests')}
                  />
                </DashboardSection>
              )}
              <DashboardSection
                title={t('dash-work:doctor.offlineRequests')}
                action={seeAll('dashboard/doctor/offline', t('dash-work:doctor.offlineRequests'))}
              >
                <VisitList
                  {...context}
                  query={{ statuses: ['pending'], types: OFFLINE_TYPES, pageSize: PREVIEW }}
                  emptyText={t('dash-work:doctor.offlinePage.empty.requests')}
                />
              </DashboardSection>
            </div>

            <DashboardSection title={t('dash-work:doctor.today')}>
              <VisitList
                {...context}
                showQueue
                query={{
                  ...day,
                  statuses: ['confirmed', 'in_progress', 'completed', 'no_show'],
                  pageSize: 50,
                }}
                emptyText={t('dash-work:doctor.empty.today')}
              />
            </DashboardSection>

            <DashboardSection title={t('dash-work:doctor.todayOnline')}>
              {vetId ? (
                <OnlineConsultList
                  {...context}
                  vetId={vetId}
                  query={{
                    ...day,
                    statuses: ['confirmed', 'in_call', 'completed'],
                    soonestFirst: true,
                  }}
                  emptyText={t('dash-work:doctor.empty.todayOnline')}
                />
              ) : (
                <EmptyState title={t('dash-work:doctor.onlinePage.noConsults')} />
              )}
            </DashboardSection>

            <DashboardSection title={t('dash-work:doctor.payments.recent')}>
              <PaymentList {...context} pageSize={5} />
            </DashboardSection>
          </div>
        );
      }}
    </DoctorPage>
  );
}

const COUNT_LIMIT = 100;

/** Adds up the lists. A "+" says that one of them had more than was counted. */
function total(pages: Page<unknown>[]): number | string {
  const sum = pages.reduce((n, page) => n + page.items.length, 0);
  return pages.some((page) => page.hasMore) ? `${sum}+` : sum;
}

type Counts = Record<'online' | 'offline' | 'today' | 'done', number | string> & { income: number };

function Totals({
  workplace,
  version,
  day,
}: DoctorPageContext & { day: { from: string; to: string } }) {
  const { t, locale } = useLocale();

  /** The same counting for the database and the demo. */
  async function count(
    visits: (query: DoctorVisitQuery) => Page<unknown> | Promise<Page<unknown>>,
    consults: (query: DoctorConsultQuery) => Page<unknown> | Promise<Page<unknown>>,
    payments: (
      query: DoctorPaymentQuery
    ) => ReturnType<typeof demoPayments> | ReturnType<typeof listDoctorPayments>
  ): Promise<Counts> {
    const pageSize = COUNT_LIMIT;
    const [online, offline, visitsToday, consultsToday, visitsDone, consultsDone, paid] =
      await Promise.all([
        consults({ statuses: ['pending_payment'], pageSize }),
        visits({ statuses: ['pending'], types: OFFLINE_TYPES, pageSize }),
        visits({ ...day, statuses: ['confirmed', 'in_progress', 'completed'], pageSize }),
        consults({ ...day, statuses: ['confirmed', 'in_call', 'completed'], pageSize }),
        visits({ ...day, statuses: ['completed'], pageSize }),
        consults({ ...day, statuses: ['completed'], pageSize }),
        payments({ ...day, pageSize }),
      ]);
    return {
      online: total([online]),
      offline: total([offline]),
      today: total([visitsToday, consultsToday]),
      done: total([visitsDone, consultsDone]),
      income: receivedTotal(paid.items),
    };
  }

  const [counts, , loadState] = useLiveData<Counts | null>(
    (client) =>
      count(
        (query) => listDoctorVisits(client, workplace, query),
        (query) =>
          workplace.vetId
            ? listDoctorOnlineConsults(client, workplace.vetId, query)
            : { items: [], hasMore: false },
        (query) => listDoctorPayments(client, workplace, query)
      ),
    {
      empty: null,
      sample: () => count(demoVisits, demoConsults, demoPayments),
      deps: [workplace, version],
    }
  );
  const cards = [
    ['online', Video, 'dashboard/doctor/online'],
    ['offline', Hospital, 'dashboard/doctor/offline'],
    ['today', CalendarCheck, undefined],
    ['done', CheckCircle2, undefined],
    ['income', Banknote, undefined],
  ] as const;

  return (
    <DashboardSection title={t('dash-work:doctor.totals.title')}>
      <LoadGate state={loadState}>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {cards.map(([key, icon, path]) => (
            <StatCard
              key={key}
              label={t(`dash-work:doctor.totals.${key}`)}
              value={
                counts && (key === 'income' ? formatCurrency(counts.income, locale) : counts[key])
              }
              icon={icon}
              href={path && `/${locale}/${path}`}
              tone={
                (key === 'online' || key === 'offline') && counts && counts[key] !== 0
                  ? 'warning'
                  : 'default'
              }
            />
          ))}
        </div>
      </LoadGate>
    </DashboardSection>
  );
}
