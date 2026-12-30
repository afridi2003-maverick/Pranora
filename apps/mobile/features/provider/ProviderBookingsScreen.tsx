import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import {
  bookingErrorKey,
  canJoinVisitCall,
  completeBooking,
  confirmBooking,
  countProviderBookings,
  getMyClinic,
  listProviderBookings,
  markNoShow,
  recordCashPayment,
  rejectBooking,
  startConsultation,
  toPage,
  type BookingDetails,
  type BookingStatus,
  type Page as PageOf,
  type TypedSupabaseClient,
} from '@pranora/api';
import { BusinessPicker } from '../../components/BusinessPicker';
import { EmptyCard, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { formatVisitTime } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { SAMPLE_BOOKINGS } from '../../lib/samples';
import { JoinCallButton } from '../calls/JoinCallButton';
import { AuthField } from '../auth/AuthForm';
import { Btn, Choices, Dialog, Notice, Page, Row, StatusTag, Txt } from '../payments/kit';
import { NoClinicNotice } from './NoClinicNotice';

const TABS = {
  pending: ['pending'],
  confirmed: ['confirmed'],
  inProgress: ['in_progress'],
  completed: ['completed', 'cancelled_by_provider', 'cancelled_by_owner', 'no_show', 'expired'],
} satisfies Record<string, BookingStatus[]>;
type Tab = keyof typeof TABS;
type Counts = Record<Tab, number>;

const TAB_NAMES = Object.keys(TABS) as Tab[];
const PAGE_SIZE = 20;
const CAN_COLLECT: BookingStatus[] = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'no_show',
  'expired',
];

export const STATUS_KEY: Record<BookingStatus, string> = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'inProgress',
  completed: 'completed',
  cancelled_by_owner: 'cancelledByOwner',
  cancelled_by_provider: 'cancelledByProvider',
  no_show: 'noShow',
  expired: 'expired',
};

interface BookingsData extends PageOf<BookingDetails> {
  hasClinic: boolean;
  counts: Counts;
}

const countBy = (count: (tab: Tab) => number) =>
  Object.fromEntries(TAB_NAMES.map((name) => [name, count(name)])) as Counts;
const NO_BOOKINGS: BookingsData = {
  hasClinic: true,
  items: [],
  hasMore: false,
  counts: countBy(() => 0),
};
const samplesIn = (tab: Tab) =>
  SAMPLE_BOOKINGS.filter((b) => (TABS[tab] as BookingStatus[]).includes(b.status));

type Asking = { kind: 'decline' | 'noShow' | 'cash'; booking: BookingDetails };

export function ProviderBookingsScreen() {
  return (
    <BusinessPicker kind="clinic">
      <ProviderBookings />
    </BusinessPicker>
  );
}

function ProviderBookings() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const now = useNow();
  const [tab, setTab] = useState<Tab>('pending');
  const [page, setPage] = useState(0);
  const [{ hasClinic, items, hasMore, counts }, state] = useLiveData<BookingsData>(
    async (client) => {
      const clinic = await getMyClinic(client, await readBusinessChoice('clinic'));
      if (!clinic) return { ...NO_BOOKINGS, hasClinic: false };
      const locationId = clinic.location.id;
      const [rows, ...totals] = await Promise.all([
        listProviderBookings(client, locationId, {
          statuses: TABS[tab],
          newestFirst: tab === 'completed',
          // One more than a page, to know whether another follows
          limit: PAGE_SIZE + 1,
          offset: page * PAGE_SIZE,
        }),
        ...TAB_NAMES.map((name) => countProviderBookings(client, locationId, TABS[name])),
      ]);
      return {
        hasClinic: true,
        ...toPage(rows, PAGE_SIZE),
        counts: countBy((name) => totals[TAB_NAMES.indexOf(name)]!),
      };
    },
    {
      empty: NO_BOOKINGS,
      sample: {
        hasClinic: true,
        items: samplesIn(tab),
        hasMore: false,
        counts: countBy((name) => samplesIn(name).length),
      },
      deps: [tab, page],
    }
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [reason, setReason] = useState('');
  const [receipt, setReceipt] = useState<BookingDetails | null>(null);

  // The last booking of a page can move to another tab
  useEffect(() => {
    if (state.status === 'ready' && items.length === 0 && page > 0) setPage(page - 1);
  }, [state.status, items.length, page]);

  const ask = (kind: Asking['kind'], booking: BookingDetails) => {
    setNotice(null);
    setReason('');
    setAsking({ kind, booking });
  };

  const change = async (save: (client: TypedSupabaseClient) => Promise<unknown>, done: string) => {
    setBusy(true);
    setNotice(null);
    const { error } = await state.save(
      async (client) => void (await save(client)),
      (err) => t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`)
    );
    setBusy(false);
    setAsking(null);
    setNotice(error ?? done);
    return !error;
  };

  const price = (booking: BookingDetails) =>
    booking.price == null ? '—' : formatCurrency(booking.price, locale);

  const confirmAsked = () => {
    if (!asking) return;
    const { kind, booking } = asking;
    if (kind === 'decline') {
      void change(
        (c) => rejectBooking(c, booking.id, reason.trim()),
        t('dash-work:doctor.done.cancelled_by_provider')
      );
    } else if (kind === 'noShow') {
      void change((c) => markNoShow(c, booking.id), t('dash-work:doctor.done.no_show'));
    } else {
      void change(
        (c) => recordCashPayment(c, { bookingId: booking.id, amount: booking.price ?? undefined }),
        t('dash-work:doctor.bookings.cashDone')
      ).then((saved) => saved && setReceipt(booking));
    }
  };

  return (
    <Page
      title={t('dash-work:doctor.bookings.title')}
      subtitle={t('dash-work:doctor.bookings.text')}
    >
      <Notice text={notice} />
      <Choices<Tab>
        value={tab}
        onChange={(value) => {
          setNotice(null);
          setPage(0);
          setTab(value);
        }}
        options={TAB_NAMES.map((id) => ({
          id,
          label:
            state.status === 'ready'
              ? `${t(`booking:provider.tabs.${id}`)} (${formatNumber(counts[id], locale)})`
              : t(`booking:provider.tabs.${id}`),
        }))}
      />
      <LoadGate state={state}>
        {!hasClinic ? (
          <NoClinicNotice />
        ) : (
          <>
            {items.length === 0 && <EmptyCard title={t(`booking:provider.empty.${tab}`)} />}
            {items.map((booking) => {
              const isPaid = booking.paymentStatus === 'paid';
              const service = (isBangla && booking.serviceNameBn) || booking.serviceNameEn;
              const code = t('dash-work:doctor.bookings.code', { code: booking.code });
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
                    <>
                      {canJoinVisitCall(booking, now) && (
                        <JoinCallButton kind="booking" id={booking.id} who={booking.petName} />
                      )}
                      {booking.status === 'pending' && (
                        <>
                          <Btn
                            disabled={busy}
                            label={t('booking:provider.actions.confirm')}
                            onPress={() =>
                              void change(
                                (c) => confirmBooking(c, booking.id),
                                t('dash-work:doctor.done.confirmed')
                              )
                            }
                          />
                          <Btn
                            kind="secondary"
                            disabled={busy}
                            label={t('booking:provider.actions.decline')}
                            onPress={() => ask('decline', booking)}
                          />
                        </>
                      )}
                      {booking.status === 'confirmed' && (
                        <>
                          <Btn
                            disabled={busy}
                            label={t('booking:provider.actions.startVisit')}
                            onPress={() =>
                              void change(
                                (c) => startConsultation(c, booking.id),
                                t('dash-work:doctor.done.in_progress')
                              )
                            }
                          />
                          <Btn
                            kind="secondary"
                            disabled={busy}
                            label={t('booking:provider.actions.noShow')}
                            onPress={() => ask('noShow', booking)}
                          />
                        </>
                      )}
                      {booking.status === 'in_progress' && (
                        <Btn
                          disabled={busy}
                          label={t('booking:provider.actions.complete')}
                          onPress={() =>
                            void change(
                              (c) => completeBooking(c, booking.id),
                              t('dash-work:doctor.done.completed')
                            )
                          }
                        />
                      )}
                      {!isPaid && CAN_COLLECT.includes(booking.status) && (
                        <Btn
                          kind="secondary"
                          disabled={busy}
                          label={t('booking:payment.collectCash')}
                          onPress={() => ask('cash', booking)}
                        />
                      )}
                      {!!booking.petId && ['in_progress', 'completed'].includes(booking.status) && (
                        <Btn
                          kind="secondary"
                          label={t('health:prescription.write')}
                          onPress={() =>
                            router.push(`/provider/prescription?booking=${booking.id}` as never)
                          }
                        />
                      )}
                    </>
                  }
                >
                  <Txt tone="textSecondary">
                    {[booking.ownerName, service, code].filter(Boolean).join(' · ')}
                  </Txt>
                  <Txt size={15}>
                    {[
                      booking.serialNo != null &&
                        t('dash-work:doctor.serial', {
                          serial: formatNumber(booking.serialNo, locale),
                        }),
                      booking.startsAt
                        ? formatVisitTime(booking.startsAt, locale)
                        : t('dash-work:doctor.noTime'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Txt>
                  <Txt size={15}>
                    {[
                      price(booking),
                      t(`booking:payment.${booking.paymentMethod}`),
                      t(`booking:payment.${isPaid ? 'paid' : 'pending'}`),
                    ].join(' · ')}
                  </Txt>
                  {!!booking.problemNote && <Txt size={15}>{booking.problemNote}</Txt>}
                  {!!booking.cancelReason && (
                    <Txt tone="textSecondary">
                      {`${t('dash-work:doctor.bookings.reason')}: ${booking.cancelReason}`}
                    </Txt>
                  )}
                </RecordCard>
              );
            })}
            {(page > 0 || hasMore) && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn
                  flex
                  kind="secondary"
                  disabled={page === 0}
                  label={t('dash-work:common.previous')}
                  onPress={() => setPage(page - 1)}
                />
                <Btn
                  flex
                  kind="secondary"
                  disabled={!hasMore}
                  label={t('dash-work:common.next')}
                  onPress={() => setPage(page + 1)}
                />
              </View>
            )}
          </>
        )}
      </LoadGate>

      {asking && (
        <Dialog
          title={t(
            asking.kind === 'cash'
              ? 'dash-work:doctor.bookings.cashTitle'
              : `dash-work:doctor.${asking.kind}.title`
          )}
          onClose={() => setAsking(null)}
        >
          {asking.kind === 'decline' ? (
            <AuthField
              label={t('dash-work:doctor.decline.reason')}
              value={reason}
              onChangeText={setReason}
              maxLength={500}
              multiline
            />
          ) : (
            <Txt>
              {asking.kind === 'noShow'
                ? t('dash-work:doctor.noShow.text')
                : t('dash-work:doctor.bookings.cashText', {
                    amount: price(asking.booking),
                    code: asking.booking.code,
                  })}
            </Txt>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn
              flex
              kind="secondary"
              disabled={busy}
              label={t('dash-work:common.cancel')}
              onPress={() => setAsking(null)}
            />
            <Btn
              flex
              kind={asking.kind === 'cash' ? 'primary' : 'danger'}
              disabled={busy || (asking.kind === 'decline' && !reason.trim())}
              label={t(
                asking.kind === 'decline'
                  ? 'dash-work:doctor.actions.decline'
                  : asking.kind === 'noShow'
                    ? 'dash-work:doctor.actions.noShow'
                    : 'booking:payment.collectCash'
              )}
              onPress={confirmAsked}
            />
          </View>
        </Dialog>
      )}

      {receipt && (
        <Dialog title={t('booking:payment.receipt')} onClose={() => setReceipt(null)}>
          <Txt tone="textSecondary">{t('booking:payment.receiptNotice')}</Txt>
          <Row label={t('dash-work:doctor.bookings.number')} value={receipt.code} />
          <Row label={t('booking:summary.pet')} value={receipt.petName || '—'} />
          <Row label={t('booking:summary.price')} value={price(receipt)} />
          <Row label={t('booking:payment.method')} value={t('booking:payment.cash')} />
          <Btn label={t('dash-work:doctor.bookings.close')} onPress={() => setReceipt(null)} />
        </Dialog>
      )}
    </Page>
  );
}
