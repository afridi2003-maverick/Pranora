'use client';

import React, { useState } from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  bookingErrorKey,
  getMyClinic,
  listProviderBookings,
  confirmBooking,
  startConsultation,
  completeBooking,
  getProviderDashboardSummary,
  getProviderSerialQueue,
  type BookingDetails,
  type BookingStatus,
  type ProviderRow,
  type ProviderLocationRow,
  type ProviderDashboardStats,
  type SerialQueueItem,
  type TypedSupabaseClient,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { formatTime, toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { changeDemoBooking, demoClinicDay } from '../../lib/demoWork';
import { NoClinicNotice } from './NoClinicNotice';

const STATUS_CHIP: Record<string, 'pending' | 'confirmed' | 'completed' | 'neutral'> = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'confirmed',
  completed: 'completed',
};

interface ClinicDay {
  profile: ProviderRow;
  location: ProviderLocationRow;
  stats: ProviderDashboardStats;
  serials: SerialQueueItem[];
  bookings: BookingDetails[];
}

const TABS = ['serials', 'schedule', 'info'] as const;
type Tab = (typeof TABS)[number];

type NextStatus = 'confirmed' | 'in_progress' | 'completed';
const SAVE = {
  confirmed: confirmBooking,
  in_progress: startConsultation,
  completed: completeBooking,
};
const NEXT: Partial<Record<BookingStatus, { status: NextStatus; action: string }>> = {
  pending: { status: 'confirmed', action: 'confirm' },
  confirmed: { status: 'in_progress', action: 'start' },
  in_progress: { status: 'completed', action: 'complete' },
};

/** Today at the clinic: the serial queue, the day's visits and what customers see about it. */
export function ProviderDashboard() {
  const { t, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('serials');
  const [busy, setBusy] = useState(false);

  const [data, , loadState] = useLiveData<ClinicDay | null>(
    async (client) => {
      const clinic = await getMyClinic(client, readBusinessChoice('clinic'));
      if (!clinic) return null;
      const locationId = clinic.location.id;
      const [stats, serials, bookings] = await Promise.all([
        getProviderDashboardSummary(client, locationId),
        getProviderSerialQueue(client, locationId),
        listProviderBookings(client, locationId, {
          date: toDhakaDate(new Date()),
        }),
      ]);
      return {
        profile: clinic.provider,
        location: clinic.location,
        stats,
        serials,
        bookings,
      };
    },
    { empty: null, sample: demoClinicDay }
  );

  /** Saves the changes in order, then loads the day again so every number matches. */
  async function run(changes: { id: string; status: NextStatus }[], message: string) {
    setBusy(true);
    try {
      for (const { id, status } of changes) {
        if (isLive) await SAVE[status](supabase as TypedSupabaseClient, id);
        else changeDemoBooking(id, { status });
      }
      showToast({ type: 'success', message });
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`),
      });
    } finally {
      loadState.reload();
      setBusy(false);
    }
  }

  const name = data && ((isBangla ? data.location.name_bn : null) ?? data.location.name_en);

  return (
    <>
      <PageHeading
        title={t('dash-work:doctor.clinic.title')}
        text={name ?? t('dash-work:doctor.clinic.text')}
      />
      <LoadGate state={loadState}>
        {!data ? (
          <NoClinicNotice />
        ) : (
          <>
            <Stats stats={data.stats} serials={data.serials} />
            <FilterTabs
              label={t('dash-work:doctor.clinic.filter')}
              value={tab}
              onChange={setTab}
              options={TABS.map((value) => ({
                value,
                label: t(`dash-work:doctor.clinic.tabs.${value}`),
              }))}
            />
            {tab === 'serials' && <SerialQueue data={data} busy={busy} onRun={run} />}
            {tab === 'schedule' &&
              (data.bookings.length === 0 ? (
                <EmptyState title={t('dash-work:doctor.empty.today')} />
              ) : (
                <ul className="space-y-3">
                  {data.bookings.map((booking) => {
                    const next = NEXT[booking.status];
                    const service =
                      (isBangla ? booking.serviceNameBn : null) ?? booking.serviceNameEn;
                    return (
                      <li key={booking.id}>
                        <Card className="p-4 border-stroke-subtle space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h2 className="text-base font-semibold text-content-primary break-words">
                                {booking.petName ?? t('dash-work:doctor.unknownPet')}
                              </h2>
                              <p className="text-sm text-content-secondary break-words">
                                {[booking.ownerName, service].filter(Boolean).join(' · ')}
                              </p>
                              <p className="mt-1 text-base text-content-primary">
                                {booking.startsAt
                                  ? formatTime(booking.startsAt, isBangla)
                                  : t('dash-work:doctor.noTime')}
                              </p>
                            </div>
                            <Chip
                              variant="status"
                              statusType={STATUS_CHIP[booking.status] ?? 'neutral'}
                              label={t(
                                `booking:status.${booking.status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`
                              )}
                              className="shrink-0"
                            />
                          </div>
                          {next && (
                            <Button
                              disabled={busy}
                              onClick={() =>
                                run(
                                  [{ id: booking.id, status: next.status }],
                                  t(`dash-work:doctor.done.${next.status}`)
                                )
                              }
                            >
                              {t(`dash-work:doctor.actions.${next.action}`)}
                            </Button>
                          )}
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              ))}
            {tab === 'info' && <ClinicInfo {...data} />}
          </>
        )}
      </LoadGate>
    </>
  );
}

function Stats({ stats, serials }: Pick<ClinicDay, 'stats' | 'serials'>) {
  const { t, locale } = useLocale();
  const serving = serials.find((s) => s.status === 'serving')?.serialNo ?? null;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      <StatCard
        label={t('dash-work:doctor.clinic.stats.pending')}
        value={stats.pendingRequestsCount}
        tone={stats.pendingRequestsCount > 0 ? 'warning' : 'default'}
      />
      <StatCard label={t('dash-work:doctor.clinic.stats.serving')} value={serving} />
      <StatCard
        label={t('dash-work:doctor.clinic.stats.serials')}
        value={stats.activeSerialsCount}
      />
      <StatCard
        label={t('dash-work:doctor.clinic.stats.appointments')}
        value={stats.todayAppointmentsCount}
      />
      <StatCard
        label={t('dash-work:doctor.clinic.stats.completed')}
        value={stats.completedTodayCount}
      />
      <StatCard
        label={t('dash-work:doctor.clinic.stats.revenue')}
        value={formatCurrency(stats.todayRevenue, locale)}
      />
    </div>
  );
}

function SerialQueue({
  data: { serials, bookings },
  busy,
  onRun,
}: {
  data: ClinicDay;
  busy: boolean;
  onRun: (changes: { id: string; status: NextStatus }[], message: string) => Promise<void>;
}) {
  const { t, locale } = useLocale();
  if (serials.length === 0) return <EmptyState title={t('dash-work:doctor.clinic.noSerials')} />;

  const serving = serials.find((s) => s.status === 'serving');
  const next = serials.find((s) => s.status === 'waiting');
  const waiting = serials.filter((s) => s.status === 'waiting').length;
  const serialText = (serialNo: number) =>
    t('dash-work:doctor.serial', { serial: formatNumber(serialNo, locale) });

  /** Finishes the pet being seen now and starts the next one in line. */
  function callNext() {
    if (!next) return;
    const isPending = bookings.find((b) => b.id === next.bookingId)?.status === 'pending';
    void onRun(
      [
        ...(serving ? [{ id: serving.bookingId, status: 'completed' as const }] : []),
        ...(isPending ? [{ id: next.bookingId, status: 'confirmed' as const }] : []),
        { id: next.bookingId, status: 'in_progress' as const },
      ],
      t('dash-work:doctor.clinic.called', {
        serial: formatNumber(next.serialNo, locale),
      })
    );
  }

  return (
    <div className="space-y-3">
      <Card
        variant="tinted"
        className="p-4 flex flex-wrap items-center justify-between gap-4 text-content-primary"
      >
        <div role="status">
          <p className="text-xl font-bold">
            {serving
              ? t('dash-work:doctor.nowServing', {
                  serial: formatNumber(serving.serialNo, locale),
                })
              : t('dash-work:doctor.clinic.nobody')}
          </p>
          <p className="text-base">
            {t('dash-work:doctor.waiting', {
              count: formatNumber(waiting, locale),
            })}
          </p>
        </div>
        {(next || serving) && (
          <Button
            disabled={busy}
            onClick={
              next
                ? callNext
                : () =>
                    onRun(
                      [{ id: serving!.bookingId, status: 'completed' }],
                      t('dash-work:doctor.done.completed')
                    )
            }
          >
            {next
              ? t('dash-work:doctor.clinic.callNext', {
                  serial: formatNumber(next.serialNo, locale),
                })
              : t('dash-work:doctor.actions.complete')}
          </Button>
        )}
      </Card>
      <ul className="space-y-3">
        {serials.map((serial) => (
          <li key={serial.bookingId}>
            <Card className="p-4 border-stroke-subtle flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-content-primary break-words">
                  {serialText(serial.serialNo)} · {serial.patientName}
                </h2>
                <p className="text-sm text-content-secondary">
                  {t(`pets:species.${serial.species}`, {
                    defaultValue: serial.species,
                  })}{' '}
                  · {serial.code}
                </p>
              </div>
              <Chip
                variant="status"
                statusType={
                  serial.status === 'serving'
                    ? 'confirmed'
                    : serial.status === 'completed'
                      ? 'completed'
                      : 'pending'
                }
                label={t(`dash-work:doctor.clinic.serialStatus.${serial.status}`)}
                className="shrink-0"
              />
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ClinicInfo({ profile, location }: Pick<ClinicDay, 'profile' | 'location'>) {
  const { t, isBangla } = useLocale();
  const facts = [
    [t('dash-work:doctor.clinic.name'), (isBangla ? location.name_bn : null) ?? location.name_en],
    [
      t('dash-work:doctor.clinic.address'),
      (isBangla ? location.address_bn : null) ?? location.address_en ?? '—',
    ],
    [t('dash-work:doctor.clinic.phone'), location.phone ?? profile.phone ?? '—'],
    [
      t('dash-work:doctor.clinic.verification'),
      t(
        `dash-work:doctor.clinic.${profile.verification === 'verified' ? 'verified' : 'unverified'}`
      ),
    ],
    [
      t('dash-work:doctor.clinic.emergency'),
      t(`dash-work:doctor.clinic.${location.has_emergency ? 'available' : 'unavailable'}`),
    ],
  ];
  return (
    <Card className="p-4 border-stroke-subtle">
      <dl className="grid gap-4 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-content-secondary">{label}</dt>
            <dd className="text-base font-semibold text-content-primary break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
