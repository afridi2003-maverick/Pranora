'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { formatCurrency, formatDuration, formatNumber, useLocale } from '@pranora/i18n';
import { AlertTriangle, Button, Card, Chip, Clock, Modal } from '@pranora/ui';
import {
  bookingErrorKey,
  canJoinVisitCall,
  listUserBookings,
  cancelBooking,
  rescheduleBooking,
  checkCancellationCutoff,
  CANCELLATION_REASONS,
  getAvailableSlots,
  type AvailableSlotsResponse,
  type BookingDetails,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useToast } from '../../components/ToastProvider';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { LoadGate } from '../../components/LoadGate';
import { EmptyState, FilterTabs, PageHeading } from '../../components/dashboard';
import { formatDateTime, formatTime, toDhakaDate } from '../../lib/booking';

const STATUS_TYPE_MAP: Record<string, 'pending' | 'confirmed' | 'completed' | 'emergency' | 'neutral'> = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'confirmed',
  completed: 'completed',
  cancelled_by_owner: 'neutral',
  cancelled_by_provider: 'neutral',
  no_show: 'emergency',
  expired: 'neutral',
};

/** The English value is what gets saved. Only the label is translated. */
const REASON_LABELS: Record<(typeof CANCELLATION_REASONS)[number], string> = {
  'Schedule conflict': 'schedule',
  'Pet health improved / not needed': 'improved',
  'Found alternative care': 'alternative',
  'Financial reasons': 'financial',
  'Emergency arose': 'emergency',
  Other: 'other',
};

/** Shown only in demo mode */
const MOCK_BOOKINGS: BookingDetails[] = [
  {
    id: 'mock-1',
    code: 'PRN-24K7Q9',
    ownerId: 'user-1',
    petId: 'pet-1',
    locationId: 'loc-dhaka-mirpur',
    vetId: null,
    providerServiceId: 'svc-1',
    type: 'slot',
    status: 'confirmed',
    startsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    endsAt: null,
    serialNo: null,
    addressId: null,
    problemNote: 'Routine vaccination & check-up',
    attachments: [],
    price: 500,
    paymentMethod: 'cash',
    paymentStatus: 'pending',
    cancelReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    clinicNameEn: 'Green Paw Clinic (demo)',
    clinicNameBn: 'সবুজ থাবা ক্লিনিক (ডেমো)',
    clinicAddressEn: 'Road 2, Mirpur 10, Dhaka',
    clinicAddressBn: 'রোড ২, মিরপুর ১০, ঢাকা',
    clinicPhone: '01700000000',
  },
  {
    id: 'mock-2',
    code: 'PRN-99A1B2',
    ownerId: 'user-1',
    petId: 'pet-2',
    locationId: 'loc-dhaka-dhanmondi',
    vetId: null,
    providerServiceId: 'svc-2',
    type: 'slot',
    status: 'pending',
    // Imminent appointment within 1 hour to test cut-off display
    startsAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
    endsAt: null,
    serialNo: null,
    addressId: null,
    problemNote: 'Skin itchiness',
    attachments: [],
    price: 600,
    paymentMethod: 'cash',
    paymentStatus: 'pending',
    cancelReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

type BookingTab = 'upcoming' | 'past';

export function MyBookings() {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const now = useNow();
  const { available: canPayOnline, pay } = useOnlinePayment();
  const { showToast } = useToast();
  const [payingId, setPayingId] = useState<string | null>(null);

  const payOnline = async (bookingId: string) => {
    setPayingId(bookingId);
    try {
      await pay({ bookingId }, 'card');
    } catch (err) {
      console.error('Payment could not be started', err);
      showToast({ type: 'warning', message: t('booking:online.startFailed') });
      setPayingId(null);
    }
  };
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [bookings, setBookings, loadState] = useLiveData<BookingDetails[]>(listUserBookings, {
    empty: [],
    sample: MOCK_BOOKINGS,
  });
  const [actionError, setActionError] = useState<string | null>(null);

  // Cancellation Modal State
  const [cancelTargetBooking, setCancelTargetBooking] = useState<BookingDetails | null>(null);
  const [cancelReason, setCancelReason] = useState<string>(CANCELLATION_REASONS[0]);
  const [cancelCustomNote, setCancelCustomNote] = useState<string>('');
  const [cancelling, setCancelling] = useState(false);

  // Reschedule Modal State
  const [rescheduleTargetBooking, setRescheduleTargetBooking] = useState<BookingDetails | null>(null);
  const [newDate, setNewDate] = useState(() => toDhakaDate(new Date(Date.now() + 86_400_000)));
  const [newStartsAt, setNewStartsAt] = useState('');
  const [availability, setAvailability] = useState<AvailableSlotsResponse | null>(null);
  const [slotsFailed, setSlotsFailed] = useState(false);
  const [rescheduleReason, setRescheduleReason] = useState<string>('');
  const [rescheduling, setRescheduling] = useState(false);

  // Offer only times the clinic really has free
  const rescheduleId = rescheduleTargetBooking?.id;
  useEffect(() => {
    if (!rescheduleTargetBooking) return;
    let active = true;
    setNewStartsAt('');
    setSlotsFailed(false);
    if (!isLive) {
      const at = (hour: string) => `${newDate}T${hour}:00:00+06:00`;
      setAvailability({
        mode: 'slot',
        date: newDate,
        locationId: rescheduleTargetBooking.locationId,
        slots: ['10', '11', '15'].map((h) => ({
          startsAt: at(h),
          endsAt: at(h),
          isAvailable: true,
          capacity: 1,
          remainingCapacity: 1,
        })),
      });
      return;
    }
    setAvailability(null);
    getAvailableSlots(supabase, {
      locationId: rescheduleTargetBooking.locationId,
      vetId: rescheduleTargetBooking.vetId || undefined,
      date: newDate,
    })
      .then((res) => active && setAvailability(res))
      .catch(() => active && setSlotsFailed(true));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rescheduleId, newDate, isLive, supabase]);

  const freeSlots = (availability?.slots ?? []).filter((s) => s.isAvailable);
  const nextSerial = availability?.serials?.find((s) => s.isAvailable);
  const isSerial = rescheduleTargetBooking?.type === 'serial';
  const canReschedule = isSerial ? Boolean(nextSerial) : Boolean(newStartsAt);

  const handleConfirmCancel = async () => {
    if (!cancelTargetBooking) return;
    setCancelling(true);
    setActionError(null);

    const fullReason = cancelReason === 'Other' && cancelCustomNote.trim()
      ? cancelCustomNote.trim()
      : cancelCustomNote.trim()
      ? `${cancelReason}: ${cancelCustomNote.trim()}`
      : cancelReason;

    try {
      if (isLive) {
        await cancelBooking(supabase, {
          bookingId: cancelTargetBooking.id,
          reason: fullReason,
        });
      }

      setBookings((prev) =>
        prev.map((b) =>
          b.id === cancelTargetBooking.id
            ? { ...b, status: 'cancelled_by_owner', cancelReason: fullReason }
            : b
        )
      );
      setCancelTargetBooking(null);
      setCancelCustomNote('');
    } catch (err) {
      setActionError(t(`booking:errors.${bookingErrorKey(err, 'cancelFailed')}`));
      setCancelTargetBooking(null);
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTargetBooking) return;
    setRescheduling(true);
    setActionError(null);

    const startsAt = isSerial ? nextSerial?.sessionStart : newStartsAt;
    const serialNo = isSerial ? nextSerial?.serialNo : undefined;
    if (!startsAt) {
      setRescheduling(false);
      return;
    }

    try {
      if (isLive) {
        await rescheduleBooking(supabase, {
          bookingId: rescheduleTargetBooking.id,
          startsAt,
          serialNo,
          reason: rescheduleReason.trim() || undefined,
        });
      }

      setBookings((prev) =>
        prev.map((b) =>
          b.id === rescheduleTargetBooking.id
            ? {
                ...b,
                startsAt,
                serialNo: serialNo ?? b.serialNo,
                status: 'pending',
                cancelReason: rescheduleReason.trim() ? `Rescheduled: ${rescheduleReason}` : b.cancelReason,
              }
            : b
        )
      );
      setRescheduleTargetBooking(null);
      setRescheduleReason('');
    } catch (err) {
      setActionError(t(`booking:errors.${bookingErrorKey(err, 'rescheduleFailed')}`));
      setRescheduleTargetBooking(null);
    } finally {
      setRescheduling(false);
    }
  };

  const upcoming = bookings.filter((b) =>
    ['pending', 'confirmed', 'in_progress'].includes(b.status)
  );
  const past = bookings.filter((b) =>
    ['completed', 'cancelled_by_owner', 'cancelled_by_provider', 'no_show', 'expired'].includes(
      b.status
    )
  );
  const displayed = tab === 'upcoming' ? upcoming : past;

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      pending: t('booking:status.pending'),
      confirmed: t('booking:status.confirmed'),
      in_progress: t('booking:status.inProgress'),
      completed: t('booking:status.completed'),
      cancelled_by_owner: t('booking:status.cancelledByOwner'),
      cancelled_by_provider: t('booking:status.cancelledByProvider'),
      no_show: t('booking:status.noShow'),
      expired: t('booking:status.expired'),
    };
    return map[status] ?? status;
  };

  return (
    <div className="space-y-4">
      <PageHeading title={t('booking:myBookings')} text={t('booking:cutoff.hint')} />

      <FilterTabs
        label={t('booking:myBookings')}
        options={[
          {
            value: 'upcoming',
            label: `${t('booking:upcoming')} (${formatNumber(upcoming.length, locale)})`,
          },
          { value: 'past', label: `${t('booking:past')} (${formatNumber(past.length, locale)})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {/* Error Banner */}
      {actionError && (
        <div role="alert" className="p-3 bg-danger-soft border border-danger-line text-danger text-sm rounded-lg flex justify-between items-center">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="ml-2 min-h-[48px] px-2 text-sm font-bold underline"
          >
            {t('common:actions.close')}
          </button>
        </div>
      )}

      <LoadGate state={loadState}>
      {/* Empty */}
      {displayed.length === 0 && (
        <EmptyState title={t('booking:noBookings')} />
      )}

      {/* Booking Cards */}
      {displayed.map((booking) => {
          const cutoffHours = booking.cancelCutoffHours ?? 2;
          const cutoff = checkCancellationCutoff(booking.startsAt, cutoffHours);
          const isUpcomingActive = tab === 'upcoming' && ['pending', 'confirmed'].includes(booking.status);

          return (
            <Card key={booking.id} className="p-4 space-y-3">
              {/* Header row */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-sm text-content-secondary">
                    {(isBangla ? booking.clinicNameBn : null) || booking.clinicNameEn || t('booking:summary.clinic')}
                  </p>
                  <p className="font-semibold text-content-primary font-mono text-sm mt-0.5">
                    {booking.code}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Chip
                    variant="status"
                    statusType={STATUS_TYPE_MAP[booking.status] ?? 'neutral'}
                    label={statusLabel(booking.status)}
                  />
                </div>
              </div>

              {/* Details */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-content-secondary">
                <span>
                  <strong>{t('booking:summary.date')}:</strong>{' '}
                  {formatDateTime(booking.startsAt, isBangla)}
                </span>
                {booking.serviceNameEn && (
                  <span>
                    <strong>{t('booking:summary.service')}:</strong>{' '}
                    {(isBangla && booking.serviceNameBn) || booking.serviceNameEn}
                  </span>
                )}
                {booking.petName && (
                  <span>
                    <strong>{t('booking:summary.pet')}:</strong> {booking.petName}
                  </span>
                )}
                {booking.type === 'serial' && booking.serialNo != null && (
                  <span>
                    <strong>{t('booking:summary.serial')}:</strong> #{formatNumber(booking.serialNo, locale)}
                  </span>
                )}
                {booking.paymentMethod && (
                  <span>
                    <strong>{t('booking:payment.method')}:</strong>{' '}
                    {booking.paymentMethod === 'cash'
                      ? t('booking:payment.cash')
                      : booking.paymentMethod}
                  </span>
                )}
                {booking.price != null && (
                  <span>
                    <strong>{t('booking:payment.fee')}:</strong> {formatCurrency(booking.price, locale)}
                  </span>
                )}
              </div>

              {['confirmed', 'in_progress'].includes(booking.status) &&
                (booking.type === 'slot' || booking.type === 'serial') && (
                  <ClinicToVisit booking={booking} />
                )}

              {booking.problemNote && (
                <p className="text-sm text-content-secondary italic line-clamp-2">
                  {booking.problemNote}
                </p>
              )}

              {canJoinVisitCall({ ...booking, startsAt: booking.startsAt ?? null }, now) && (
                <Link
                  href={`/${locale}/calls/room?booking=${booking.id}`}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-btn-primary px-6 font-medium text-btn-primary-text hover:opacity-90"
                >
                  {t('calls:room.join')}
                  <span className="sr-only">: {booking.code}</span>
                </Link>
              )}

              {/* Cut-off info / actions for upcoming appointments */}
              {isUpcomingActive && (
                <div className="pt-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {cutoff.canModify ? (
                    <p className="flex items-center gap-2 text-sm text-content-secondary">
                      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('booking:cutoff.remaining', {
                        time: booking.startsAt
                          ? formatDuration(cutoff.minutesRemaining - cutoffHours * 60, locale)
                          : '—',
                      })}
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 rounded bg-warning-soft px-2.5 py-1 text-sm font-medium text-warning">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('booking:cancel.cutoffClosed', { hours: formatNumber(cutoffHours, locale) })}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                    <Link
                      href={`/${locale}/bookings/reminders?booking=${booking.id}`}
                      className="inline-flex min-h-[48px] items-center px-2 text-sm font-semibold text-accent underline"
                    >
                      {t('booking:bookingReminders.open')}
                      <span className="sr-only">: {booking.code}</span>
                    </Link>
                    {canPayOnline && booking.paymentStatus !== 'paid' && !!booking.price && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={payingId !== null}
                        onClick={() => payOnline(booking.id)}
                      >
                        {t('booking:online.payNow')}
                      </Button>
                    )}
                    {cutoff.canModify ? (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="text-sm"
                          onClick={() => {
                            setRescheduleReason('');
                            setRescheduleTargetBooking(booking);
                          }}
                        >
                          {t('booking:reschedule.label')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:text-danger text-sm"
                          onClick={() => {
                            setCancelReason(CANCELLATION_REASONS[0]);
                            setCancelCustomNote('');
                            setCancelTargetBooking(booking);
                          }}
                        >
                          {t('booking:cancel.label')}
                        </Button>
                      </>
                    ) : (
                      <span className="text-sm text-content-secondary italic">
                        {isBangla ? 'ক্লিনিকে যোগাযোগ করুন' : 'Contact clinic to change'}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </Card>
          );
        })}

      </LoadGate>

      {/* Cancel Modal */}
      {cancelTargetBooking && (
        <Modal
          isOpen={true}
          onClose={() => setCancelTargetBooking(null)}
          title={t('booking:cancel.label')}
        >
          <div className="space-y-4 p-4 text-left">
            <p className="text-sm text-content-secondary">
              {isBangla
                ? `আপনি কি নিশ্চিত যে অ্যাপয়েন্টমেন্ট #${cancelTargetBooking.code} বাতিল করতে চান?`
                : `Are you sure you want to cancel appointment #${cancelTargetBooking.code}?`}
            </p>

            <div>
              <label htmlFor="my-bookings-1" className="text-sm font-semibold text-content-primary mb-1 block">
                {isBangla ? 'বাতিলের কারণ নির্বাচন করুন:' : 'Select Cancellation Reason:'}
              </label>
              <select id="my-bookings-1"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full min-h-[48px] text-sm px-3 py-2 border rounded-md bg-app-card text-content-primary"
              >
                {CANCELLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`booking:cancelReasons.${REASON_LABELS[r]}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="my-bookings-3" className="text-sm font-semibold text-content-primary mb-1 block">
                {isBangla ? 'অতিরিক্ত বিবরণ (ঐচ্ছিক):' : 'Additional Note (Optional):'}
              </label>
              <textarea id="my-bookings-3"
                value={cancelCustomNote}
                onChange={(e) => setCancelCustomNote(e.target.value)}
                placeholder={isBangla ? 'বিস্তারিত কারণ লিখুন...' : 'Add details if needed...'}
                rows={3}
                className="w-full min-h-[48px] text-sm px-3 py-2 border rounded-md"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => setCancelTargetBooking(null)}
                disabled={cancelling}
              >
                {isBangla ? 'ফিরে যান' : 'Keep Booking'}
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmCancel}
                disabled={cancelling}
              >
                {cancelling ? (isBangla ? 'বাতিল হচ্ছে...' : 'Cancelling...') : (isBangla ? 'বাতিল নিশ্চিত করুন' : 'Confirm Cancel')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Reschedule Modal */}
      {rescheduleTargetBooking && (
        <Modal
          isOpen={true}
          onClose={() => setRescheduleTargetBooking(null)}
          title={t('booking:reschedule.title')}
        >
          <div className="space-y-4 p-4 text-left">
            <p className="text-sm text-content-secondary">
              {isBangla
                ? `অ্যাপয়েন্টমেন্ট #${rescheduleTargetBooking.code}-এর জন্য নতুন তারিখ ও সময় স্লট নির্বাচন করুন:`
                : `Select a new date and time slot for appointment #${rescheduleTargetBooking.code}:`}
            </p>

            <div>
              <label htmlFor="reschedule-date" className="text-sm font-semibold text-content-primary mb-1 block">
                {t('booking:selectDate')}
              </label>
              <input
                id="reschedule-date"
                type="date"
                value={newDate}
                min={toDhakaDate(new Date())}
                onChange={(e) => e.target.value && setNewDate(e.target.value)}
                className="w-full min-h-[48px] text-sm px-3 py-2 border rounded-md bg-app-card text-content-primary"
              />
            </div>

            <div aria-live="polite">
              {slotsFailed ? (
                <p className="text-sm text-content-primary">{t('booking:errors.slotsFailed')}</p>
              ) : !availability ? (
                <p className="text-sm text-content-secondary">{t('booking:slots.loading')}</p>
              ) : isSerial && nextSerial ? (
                <p className="text-sm text-content-primary">
                  {t('booking:reschedule.serialNotice', { serial: nextSerial.serialNo })}
                </p>
              ) : !isSerial && freeSlots.length > 0 ? (
                <>
                  <label htmlFor="reschedule-time" className="text-sm font-semibold text-content-primary mb-1 block">
                    {t('booking:selectSlot')}
                  </label>
                  <select
                    id="reschedule-time"
                    value={newStartsAt}
                    onChange={(e) => setNewStartsAt(e.target.value)}
                    className="w-full min-h-[48px] text-sm px-3 py-2 border rounded-md bg-app-card text-content-primary"
                  >
                    <option value="">{t('booking:selectSlot')}</option>
                    {freeSlots.map((s) => (
                      <option key={s.startsAt} value={s.startsAt}>
                        {formatTime(s.startsAt, isBangla)}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <p className="text-sm text-content-secondary">
                  {t(availability.isClosed ? 'booking:slots.closed' : 'booking:slots.noSlots')}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="my-bookings-2" className="text-sm font-semibold text-content-primary mb-1 block">
                {isBangla ? 'সময় পরিবর্তনের কারণ (ঐচ্ছিক):' : 'Reason for Rescheduling (Optional):'}
              </label>
              <input id="my-bookings-2"
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder={isBangla ? 'যেমন: অফিসে জরুরি কাজ...' : 'e.g. Schedule conflict...'}
                className="w-full min-h-[48px] text-sm px-3 py-2 border rounded-md"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => setRescheduleTargetBooking(null)}
                disabled={rescheduling}
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmReschedule}
                disabled={rescheduling || !canReschedule}
              >
                {rescheduling
                  ? (isBangla ? 'পরিবর্তন হচ্ছে...' : 'Rescheduling...')
                  : (isBangla ? 'পরিবর্তন নিশ্চিত করুন' : 'Confirm Reschedule')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Where to bring the animal, once the clinic has accepted the booking. */
function ClinicToVisit({ booking }: { booking: BookingDetails }) {
  const { t, isBangla } = useLocale();
  const pick = (bn?: string | null, en?: string | null) => (isBangla ? bn || en : en || bn);
  const name = pick(booking.clinicNameBn, booking.clinicNameEn);
  const address = pick(booking.clinicAddressBn, booking.clinicAddressEn);
  if (!name && !address) return null;
  return (
    <section className="space-y-1 break-words rounded-xl bg-app-tinted p-4 text-base text-content-primary">
      <h3 className="font-bold">{t('booking:comeTo')}</h3>
      {name && <p className="font-semibold">{name}</p>}
      {address && <p>{address}</p>}
      {booking.clinicPhone && (
        <a
          href={`tel:${booking.clinicPhone}`}
          className="inline-flex min-h-[48px] items-center font-semibold text-accent underline-offset-4 hover:underline"
        >
          {booking.clinicPhone}
        </a>
      )}
    </section>
  );
}
