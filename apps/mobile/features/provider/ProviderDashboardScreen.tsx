import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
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
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { formatVisitHour, toDhakaDate } from '../../lib/booking';
import { SAMPLE_CLINIC_DAY } from '../../lib/samples';
import { Btn, Card, Choices, Notice, Page, Row, StatusTag, Txt } from '../payments/kit';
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
const SAVE = { confirmed: confirmBooking, in_progress: startConsultation, completed: completeBooking };
const NEXT: Partial<Record<BookingStatus, { status: NextStatus; action: string }>> = {
  pending: { status: 'confirmed', action: 'confirm' },
  confirmed: { status: 'in_progress', action: 'start' },
  in_progress: { status: 'completed', action: 'complete' },
};
const LINKS = ['bookings', 'schedule', 'prescription', 'payouts', 'clinicSetup', 'doctors'] as const;

/** Today at the clinic: the serial queue, the day's visits and what customers see about it. */
export function ProviderDashboardScreen() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const { roles } = useSession();
  const isVet = roles.some((r) => r.role === 'vet' && r.status === 'verified');
  const [tab, setTab] = useState<Tab>('serials');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [day, state] = useLiveData<ClinicDay | null>(
    async (client) => {
      const clinic = await getMyClinic(client);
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

    if (serials.length === 0) return <Txt tone="textSecondary">{t('dash-work:doctor.clinic.noSerials')}</Txt>;
    return (
      <>
        <Card>
          <Txt size={18} bold>
            {serving
              ? t('dash-work:doctor.nowServing', { serial: number(serving.serialNo) })
              : t('dash-work:doctor.clinic.nobody')}
          </Txt>
          <Txt tone="textSecondary">{t('dash-work:doctor.waiting', { count: number(waiting.length) })}</Txt>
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
                  void run([{ id: serving.bookingId, status: 'completed' }], t('dash-work:doctor.done.completed'))
                }
              />
            )
          )}
        </Card>
        {serials.map((serial) => (
          <Card key={serial.bookingId}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{`${serialText(serial.serialNo)} · ${serial.patientName}`}</Txt>
                <Txt size={13} tone="textSecondary">
                  {`${t(`pets:species.${serial.species}`)} · ${serial.code}`}
                </Txt>
              </View>
              <View>
                <StatusTag status={serial.status} label={t(`dash-work:doctor.clinic.serialStatus.${serial.status}`)} />
              </View>
            </View>
          </Card>
        ))}
      </>
    );
  };

  const renderVisits = ({ bookings }: ClinicDay) => {
    if (bookings.length === 0) return <Txt tone="textSecondary">{t('dash-work:doctor.empty.today')}</Txt>;
    return bookings.map((booking) => {
      const next = NEXT[booking.status];
      const service = (isBangla && booking.serviceNameBn) || booking.serviceNameEn;
      return (
        <Card key={booking.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Txt bold>
                {`${booking.startsAt ? formatVisitHour(booking.startsAt, locale) : t('dash-work:doctor.noTime')} · ${booking.petName || t('dash-work:doctor.unknownPet')}`}
              </Txt>
              <Txt size={13} tone="textSecondary">{[booking.ownerName, service].filter(Boolean).join(' · ')}</Txt>
            </View>
            <View>
              <StatusTag status={booking.status} label={t(`booking:status.${STATUS_KEY[booking.status]}`)} />
            </View>
          </View>
          {next && (
            <Btn
              kind="secondary"
              disabled={busy}
              label={t(`dash-work:doctor.actions.${next.action}`)}
              onPress={() =>
                void run([{ id: booking.id, status: next.status }], t(`dash-work:doctor.done.${next.status}`))
              }
            />
          )}
        </Card>
      );
    });
  };

  const renderInfo = ({ clinic: { provider, location } }: ClinicDay) => {
    const info = (key: string) => t(`dash-work:doctor.clinic.${key}`);
    return (
      <Card>
        <Row label={info('name')} value={(isBangla && location.name_bn) || location.name_en} />
        <Row label={info('address')} value={(isBangla && location.address_bn) || location.address_en} />
        <Row label={info('phone')} value={location.phone ?? provider.phone} />
        <Row
          label={info('verification')}
          value={info(provider.verification === 'verified' ? 'verified' : 'unverified')}
        />
        <Row label={info('emergency')} value={info(location.has_emergency ? 'available' : 'unavailable')} />
      </Card>
    );
  };

  const name = day && ((isBangla && day.clinic.location.name_bn) || day.clinic.location.name_en);

  return (
    <Page title={t('dash-work:doctor.clinic.title')} subtitle={name || t('dash-work:doctor.clinic.text')}>
      <Notice text={notice} />
      {/* Outside the clinic part: a vet without a clinic also gives online consultations */}
      <Btn
        kind="secondary"
        label={t('dash-work:doctor.links.online')}
        onPress={() => router.navigate('/provider/online' as never)}
      />
      {isVet && (
        <>
          <Btn
            kind="secondary"
            label={t('dash-work:doctor.links.visits')}
            onPress={() => router.navigate('/provider/visits' as never)}
          />
          <Btn
            kind="secondary"
            label={t('dash-work:doctor.links.profile')}
            onPress={() => router.navigate('/provider/profile' as never)}
          />
        </>
      )}
      <LoadGate state={state}>
        {!day ? (
          <NoClinicNotice />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {LINKS.map((link) => (
                <Btn
                  key={link}
                  kind="secondary"
                  label={t(`dash-work:doctor.links.${link}`)}
                  onPress={() => router.navigate(`/provider/${link === 'clinicSetup' ? 'clinic' : link}` as never)}
                />
              ))}
            </View>
            <Card>
              {(
                [
                  ['pending', number(day.stats.pendingRequestsCount)],
                  ['serving', day.stats.currentServingSerial == null ? '—' : number(day.stats.currentServingSerial)],
                  ['serials', number(day.stats.activeSerialsCount)],
                  ['appointments', number(day.stats.todayAppointmentsCount)],
                  ['completed', number(day.stats.completedTodayCount)],
                  ['revenue', formatCurrency(day.stats.todayRevenue, locale)],
                ] as const
              ).map(([key, value]) => (
                <Row key={key} label={t(`dash-work:doctor.clinic.stats.${key}`)} value={value} />
              ))}
            </Card>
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
    </Page>
  );
}
