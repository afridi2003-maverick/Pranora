import React, { useState } from 'react';
import { View } from 'react-native';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import {
  bookingErrorKey,
  completeBooking,
  confirmBooking,
  getMyClinic,
  getProviderDashboardSummary,
  getProviderSerialQueue,
  listProviderBookings,
  startConsultation,
  type BookingDetails,
  type BookingStatus,
  type MyClinic,
  type ProviderDashboardStats,
  type SerialQueueItem,
} from '@pranora/api';
import { BusinessPicker } from '../../components/BusinessPicker';
import { EmptyCard, RecordCard, StatGrid, type Stat } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { formatVisitHour, toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { SAMPLE_CLINIC_DAY } from '../../lib/samples';
import { useTheme } from '../../theme/ThemeProvider';
import { Btn, Card, Choices, Notice, Page, StatusTag, Txt } from '../payments/kit';
import { ClinicTiles } from './ClinicTiles';
import { NoClinicNotice } from './NoClinicNotice';
import { STATUS_KEY } from './ProviderBookingsScreen';

interface ClinicDay {
  clinic: MyClinic;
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
export function ProviderDashboardScreen() {
  return (
    <BusinessPicker kind="clinic">
      <ProviderDashboard />
    </BusinessPicker>
  );
}

function ProviderDashboard() {
  const { t, isBangla, locale } = useLocale();
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('serials');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [day, state] = useLiveData<ClinicDay | null>(
    async (client) => {
      const clinic = await getMyClinic(client, await readBusinessChoice('clinic'));
      if (!clinic) return null;
      const locationId = clinic.location.id;
      const [stats, serials, bookings] = await Promise.all([
        getProviderDashboardSummary(client, locationId),
        getProviderSerialQueue(client, locationId),
        listProviderBookings(client, locationId, { date: toDhakaDate(Date.now()) }),
      ]);
      return { clinic, stats, serials, bookings };
    },
    { empty: null, sample: SAMPLE_CLINIC_DAY }
  );

  /** Saves the changes in order, then loads the day again so every number matches. */
  const run = async (changes: { id: string; status: NextStatus }[], done: string) => {
    setBusy(true);
    setNotice(null);
    const { error } = await state.save(
      async (client) => {
        for (const { id, status } of changes) await SAVE[status](client, id);
      },
      (err) => t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`)
    );
    setBusy(false);
    setNotice(error ?? done);
  };

  const number = (value: number) => formatNumber(value, locale);
  const serialText = (serial: number) => t('dash-work:doctor.serial', { serial: number(serial) });

  const renderSerials = ({ serials, bookings }: ClinicDay) => {
    const serving = serials.find((s) => s.status === 'serving');
    const waiting = serials.filter((s) => s.status === 'waiting');
    const next = waiting[0];

    /** Finishes the pet being seen now and starts the next one in line. */
    const callNext = () => {
      if (!next) return;
      const isPending = bookings.find((b) => b.id === next.bookingId)?.status === 'pending';
      void run(
        [
          ...(serving ? [{ id: serving.bookingId, status: 'completed' as const }] : []),
          ...(isPending ? [{ id: next.bookingId, status: 'confirmed' as const }] : []),
          { id: next.bookingId, status: 'in_progress' as const },
        ],
        t('dash-work:doctor.clinic.called', { serial: number(next.serialNo) })
      );
    };

    if (serials.length === 0) return <EmptyCard title={t('dash-work:doctor.clinic.noSerials')} />;
    return (
      <>
        <Card style={{ backgroundColor: colors.accentSoft, borderColor: 'transparent' }}>
          <Txt size={20} bold>
            {serving
              ? t('dash-work:doctor.nowServing', { serial: number(serving.serialNo) })
              : t('dash-work:doctor.clinic.nobody')}
          </Txt>
          <Txt size={15}>{t('dash-work:doctor.waiting', { count: number(waiting.length) })}</Txt>
          {next ? (
            <Btn
              disabled={busy}
              label={t('dash-work:doctor.clinic.callNext', { serial: number(next.serialNo) })}
              onPress={callNext}
            />
          ) : (
            serving && (
              <Btn
                disabled={busy}
                label={t('dash-work:doctor.actions.complete')}
                onPress={() =>
                  void run(
                    [{ id: serving.bookingId, status: 'completed' }],
                    t('dash-work:doctor.done.completed')
                  )
                }
              />
            )
          )}
        </Card>
        {serials.map((serial) => (
          <RecordCard
            key={serial.bookingId}
            isCurrent={serial.status === 'serving'}
            title={`${serialText(serial.serialNo)} · ${serial.patientName}`}
            chip={
              <StatusTag
                status={serial.status}
                label={t(`dash-work:doctor.clinic.serialStatus.${serial.status}`)}
              />
            }
          >
            <Txt tone="textSecondary">{`${t(`pets:species.${serial.species}`)} · ${serial.code}`}</Txt>
          </RecordCard>
        ))}
      </>
    );
  };

  const renderVisits = ({ bookings }: ClinicDay) => {
    if (bookings.length === 0) return <EmptyCard title={t('dash-work:doctor.empty.today')} />;
    return bookings.map((booking) => {
      const next = NEXT[booking.status];
      const service = (isBangla && booking.serviceNameBn) || booking.serviceNameEn;
      return (
        <RecordCard
          key={booking.id}
          isCurrent={booking.status === 'in_progress'}
          title={booking.petName || t('dash-work:doctor.unknownPet')}
          chip={
            <StatusTag
              status={booking.status}
              label={t(`booking:status.${STATUS_KEY[booking.status]}`)}
            />
          }
          actions={
            next && (
              <Btn
                disabled={busy}
                label={t(`dash-work:doctor.actions.${next.action}`)}
                onPress={() =>
                  void run(
                    [{ id: booking.id, status: next.status }],
                    t(`dash-work:doctor.done.${next.status}`)
                  )
                }
              />
            )
          }
        >
          <Txt tone="textSecondary">{[booking.ownerName, service].filter(Boolean).join(' · ')}</Txt>
          <Txt size={15}>
            {booking.startsAt
              ? formatVisitHour(booking.startsAt, locale)
              : t('dash-work:doctor.noTime')}
          </Txt>
        </RecordCard>
      );
    });
  };

  const renderInfo = ({ clinic: { provider, location } }: ClinicDay) => {
    const info = (key: string) => t(`dash-work:doctor.clinic.${key}`);
    const facts = [
      [info('name'), (isBangla && location.name_bn) || location.name_en],
      [info('address'), (isBangla && location.address_bn) || location.address_en || '—'],
      [info('phone'), location.phone ?? provider.phone ?? '—'],
      [
        info('verification'),
        info(provider.verification === 'verified' ? 'verified' : 'unverified'),
      ],
      [info('emergency'), info(location.has_emergency ? 'available' : 'unavailable')],
    ];
    return (
      <Card style={{ gap: 16 }}>
        {facts.map(([label, value]) => (
          <View key={label}>
            <Txt tone="textSecondary">{label}</Txt>
            <Txt size={16} bold>
              {value}
            </Txt>
          </View>
        ))}
      </Card>
    );
  };

  const stat = (key: string, value: number | string | null): Stat => ({
    key,
    label: t(`dash-work:doctor.clinic.stats.${key}`),
    value,
    tone: key === 'pending' && value !== 0 ? 'warning' : 'default',
  });
  const serialNow = ({ serials }: ClinicDay) =>
    serials.find((serial) => serial.status === 'serving')?.serialNo ?? null;

  const name = day && ((isBangla && day.clinic.location.name_bn) || day.clinic.location.name_en);

  return (
    <Page
      title={t('dash-work:doctor.clinic.title')}
      subtitle={name || t('dash-work:doctor.clinic.text')}
    >
      <Notice text={notice} />
      <LoadGate state={state}>
        {!day ? (
          <NoClinicNotice />
        ) : (
          <>
            <StatGrid
              stats={[
                stat('pending', day.stats.pendingRequestsCount),
                stat('serving', serialNow(day)),
                stat('serials', day.stats.activeSerialsCount),
                stat('appointments', day.stats.todayAppointmentsCount),
                stat('completed', day.stats.completedTodayCount),
                stat('revenue', formatCurrency(day.stats.todayRevenue, locale)),
              ]}
            />
            <Choices<Tab>
              value={tab}
              onChange={setTab}
              options={TABS.map((id) => ({ id, label: t(`dash-work:doctor.clinic.tabs.${id}`) }))}
            />
            {tab === 'serials' && renderSerials(day)}
            {tab === 'schedule' && renderVisits(day)}
            {tab === 'info' && renderInfo(day)}
          </>
        )}
      </LoadGate>
      {/* Outside the clinic part: a vet without a clinic also gives online consultations */}
      <ClinicTiles without="/provider/dashboard" />
    </Page>
  );
}
