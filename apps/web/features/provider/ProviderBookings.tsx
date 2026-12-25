'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, ConfirmModal, Modal } from '@pranora/ui';
import {
  getMyClinic,
  listProviderBookings,
  confirmBooking,
  rejectBooking,
  startConsultation,
  completeBooking,
  markNoShow,
  recordCashPayment,
  type BookingDetails,
  type BookingStatus,
  type TypedSupabaseClient,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { bookingErrorKey, formatDateTime } from '../../lib/booking';
import { changeDemoBooking, demoWork } from '../../lib/demoWork';
import { NoClinicNotice } from './NoClinicNotice';
import { PagerButtons } from './PagerButtons';
import { ReasonForm } from './ReasonForm';

const STATUS_CHIP: Record<
  BookingStatus,
  { type: 'pending' | 'confirmed' | 'completed' | 'neutral'; key: string }
> = {
  pending: { type: 'pending', key: 'pending' },
  confirmed: { type: 'confirmed', key: 'confirmed' },
  in_progress: { type: 'confirmed', key: 'inProgress' },
  completed: { type: 'completed', key: 'completed' },
  cancelled_by_owner: { type: 'neutral', key: 'cancelledByOwner' },
  cancelled_by_provider: { type: 'neutral', key: 'cancelledByProvider' },
  no_show: { type: 'neutral', key: 'noShow' },
  expired: { type: 'neutral', key: 'expired' },
};

const TABS = {
  pending: ['pending'],
  confirmed: ['confirmed'],
  inProgress: ['in_progress'],
  completed: ['completed', 'cancelled_by_provider', 'cancelled_by_owner', 'no_show', 'expired'],
} satisfies Record<string, BookingStatus[]>;

type Tab = keyof typeof TABS;

const PAGE_SIZE = 20;

export function ProviderBookings() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('pending');
  const [page, setPage] = useState(0);
  const [{ hasClinic, bookings }, setData, loadState] = useLiveData<{
    hasClinic: boolean;
    bookings: BookingDetails[];
  }>(
    async (client) => {
      const clinic = await getMyClinic(client);
      if (!clinic) return { hasClinic: false, bookings: [] };
      return {
        hasClinic: true,
        bookings: await listProviderBookings(client, clinic.location.id),
      };
    },
    {
      empty: { hasClinic: true, bookings: [] },
      sample: () => ({ hasClinic: true, bookings: [...demoWork().bookings] }),
    }
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<BookingDetails | null>(null);
  const [collecting, setCollecting] = useState<BookingDetails | null>(null);
  const [absent, setAbsent] = useState<BookingDetails | null>(null);
  const [receipt, setReceipt] = useState<BookingDetails | null>(null);

  const inTab = (value: Tab) =>
    bookings.filter((b) => (TABS[value] as BookingStatus[]).includes(b.status));
  const matching = inTab(tab);
  // Answering the last booking on a page must not leave an empty one
  const shownPage = Math.min(page, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1));
  const shown = matching.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE);

  /** Saves a change and shows it in the list. Returns false when it was not saved. */
  async function change(
    booking: BookingDetails,
    result: Partial<BookingDetails>,
    save: (client: TypedSupabaseClient) => Promise<unknown>,
    message: string
  ): Promise<boolean> {
    setBusyId(booking.id);
    try {
      if (isLive) await save(supabase);
      else changeDemoBooking(booking.id, result);
      setData((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === booking.id ? { ...b, ...result } : b)),
      }));
      showToast({ type: 'success', message });
      return true;
    } catch (err: unknown) {
      showToast({
        type: 'warning',
        message: t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`),
      });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const move = (
    booking: BookingDetails,
    status: 'confirmed' | 'in_progress' | 'completed',
    save: (client: TypedSupabaseClient, id: string) => Promise<unknown>
  ) =>
    change(booking, { status }, (c) => save(c, booking.id), t(`dash-work:doctor.done.${status}`));

  async function collectCash(booking: BookingDetails) {
    const saved = await change(
      booking,
      { paymentStatus: 'paid', paymentMethod: 'cash' },
      (c) =>
        recordCashPayment(c, {
          bookingId: booking.id,
          amount: booking.price ?? undefined,
        }),
      t('dash-work:doctor.bookings.cashDone')
    );
    setCollecting(null);
    if (saved) setReceipt(booking);
  }

  const price = (booking: BookingDetails) =>
    booking.price == null ? '—' : formatCurrency(booking.price, locale);
  const statusChip = (status: BookingStatus) => (
    <Chip
      variant="status"
      statusType={STATUS_CHIP[status].type}
      label={t(`booking:status.${STATUS_CHIP[status].key}`)}
      className="shrink-0"
    />
  );

  return (
    <>
      <PageHeading
        title={t('dash-work:doctor.bookings.title')}
        text={t('dash-work:doctor.bookings.text')}
      />
      <FilterTabs
        label={t('dash-work:doctor.bookings.status')}
        value={tab}
        onChange={(value) => {
          setPage(0);
          setTab(value);
        }}
        options={(Object.keys(TABS) as Tab[]).map((value) => ({
          value,
          label: `${t(`booking:provider.tabs.${value}`)} (${formatNumber(inTab(value).length, locale)})`,
        }))}
      />

      <LoadGate state={loadState}>
        {!hasClinic ? (
          <NoClinicNotice />
        ) : shown.length === 0 ? (
          <EmptyState title={t(`booking:provider.empty.${tab}`)} />
        ) : (
          <ul className="space-y-3">
            {shown.map((booking) => {
              const busy = busyId !== null;
              const service =
                (isBangla ? booking.serviceNameBn : booking.serviceNameEn) ??
                booking.serviceNameEn ??
                booking.serviceNameBn;
              const isPaid = booking.paymentStatus === 'paid';
              const canCollect =
                !isPaid &&
                ['pending', 'confirmed', 'in_progress', 'completed', 'no_show', 'expired'].includes(
                  booking.status
                );
              return (
                <li key={booking.id}>
                  <Card className="p-4 border-stroke-subtle space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-content-primary break-words">
                          {booking.petName || t('dash-work:doctor.unknownPet')}
                        </h2>
                        <p className="text-sm text-content-secondary break-words">
                          {[
                            booking.ownerName,
                            service,
                            t('dash-work:doctor.bookings.code', {
                              code: booking.code,
                            }),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="mt-1 text-base text-content-primary">
                          {[
                            booking.serialNo != null &&
                              t('dash-work:doctor.serial', {
                                serial: formatNumber(booking.serialNo, locale),
                              }),
                            booking.startsAt
                              ? formatDateTime(booking.startsAt, isBangla)
                              : t('dash-work:doctor.noTime'),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="text-base text-content-primary">
                          {price(booking)} · {t(`booking:payment.${booking.paymentMethod}`)} ·{' '}
                          {t(`booking:payment.${isPaid ? 'paid' : 'pending'}`)}
                        </p>
                      </div>
                      {statusChip(booking.status)}
                    </div>

                    {booking.problemNote && (
                      <p className="text-base text-content-primary break-words">
                        {booking.problemNote}
                      </p>
                    )}
                    {booking.cancelReason && (
                      <p className="text-base text-content-secondary break-words">
                        {t('dash-work:doctor.bookings.reason')}: {booking.cancelReason}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 empty:hidden">
                      {booking.status === 'pending' && (
                        <>
                          <Button
                            disabled={busy}
                            onClick={() => move(booking, 'confirmed', confirmBooking)}
                          >
                            {t('booking:provider.actions.confirm')}
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => setDeclining(booking)}
                          >
                            {t('booking:provider.actions.decline')}
                          </Button>
                        </>
                      )}
                      {booking.status === 'confirmed' && (
                        <>
                          <Button
                            disabled={busy}
                            onClick={() => move(booking, 'in_progress', startConsultation)}
                          >
                            {t('booking:provider.actions.startVisit')}
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => setAbsent(booking)}
                          >
                            {t('booking:provider.actions.noShow')}
                          </Button>
                        </>
                      )}
                      {booking.status === 'in_progress' && (
                        <Button
                          disabled={busy}
                          onClick={() => move(booking, 'completed', completeBooking)}
                        >
                          {t('booking:provider.actions.complete')}
                        </Button>
                      )}
                      {canCollect && (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => setCollecting(booking)}
                        >
                          {t('booking:payment.collectCash')}
                        </Button>
                      )}
                      {booking.petId && ['in_progress', 'completed'].includes(booking.status) && (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            router.push(`/${locale}/provider/prescription?booking=${booking.id}`)
                          }
                        >
                          {t('health:prescription.write')}
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        <PagerButtons
          page={shownPage}
          hasMore={matching.length > (shownPage + 1) * PAGE_SIZE}
          onChange={setPage}
        />
      </LoadGate>

      <Modal
        isOpen={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title={t('booking:provider.declineModal.title')}
      >
        {declining && (
          <ReasonForm
            key={declining.id}
            label={t('booking:provider.declineModal.reasonLabel')}
            placeholder={t('booking:provider.declineModal.reasonPlaceholder')}
            confirmLabel={t('booking:provider.declineModal.confirm')}
            cancelLabel={t('booking:provider.declineModal.cancel')}
            busy={busyId !== null}
            onCancel={() => setDeclining(null)}
            onSubmit={async (reason) => {
              const saved = await change(
                declining,
                { status: 'cancelled_by_provider', cancelReason: reason },
                (c) => rejectBooking(c, declining.id, reason),
                t('dash-work:doctor.done.cancelled_by_provider')
              );
              if (saved) setDeclining(null);
            }}
          />
        )}
      </Modal>

      <Modal
        isOpen={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={t('booking:payment.receipt')}
      >
        {receipt && (
          <div className="space-y-4">
            <p className="text-base text-content-secondary">{t('booking:payment.receiptNotice')}</p>
            <dl className="divide-y divide-stroke-subtle text-base text-content-primary">
              {[
                [t('dash-work:doctor.bookings.number'), receipt.code],
                [t('booking:summary.pet'), receipt.petName || '—'],
                [t('booking:summary.price'), price(receipt)],
                [t('booking:payment.method'), t('booking:payment.cash')],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2">
                  <dt className="text-content-secondary">{label}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex justify-end">
              <Button onClick={() => setReceipt(null)}>
                {t('dash-work:doctor.bookings.close')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(absent)}
        onClose={() => setAbsent(null)}
        onConfirm={async () => {
          if (!absent) return;
          const saved = await change(
            absent,
            { status: 'no_show' },
            (c) => markNoShow(c, absent.id),
            t('dash-work:doctor.done.no_show')
          );
          if (saved) setAbsent(null);
        }}
        title={t('dash-work:doctor.noShow.title')}
        message={t('dash-work:doctor.noShow.text')}
        confirmLabel={t('dash-work:doctor.actions.noShow')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={busyId !== null}
      />

      <ConfirmModal
        isOpen={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        onConfirm={() => collecting && collectCash(collecting)}
        variant="primary"
        title={t('dash-work:doctor.bookings.cashTitle')}
        message={
          collecting
            ? t('dash-work:doctor.bookings.cashText', {
                code: collecting.code,
                amount: price(collecting),
              })
            : ''
        }
        confirmLabel={t('booking:payment.collectCash')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={busyId !== null}
      />
    </>
  );
}
