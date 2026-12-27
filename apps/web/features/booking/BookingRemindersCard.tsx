'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  getBookingReminders,
  scheduleBookingReminders,
  cancelBookingReminders,
  listUserBookings,
  type BookingDetails,
  type BookingReminderItem,
  type ReminderChannel,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { formatDateTime } from '../../lib/booking';

/** Shown only in demo mode */
const sampleBookings = (): BookingDetails[] => [
  {
    id: '550e8400-e29b-41d4-a716-446655440001',
    code: 'PRN-24K7Q9',
    ownerId: 'user-1',
    locationId: 'loc-dhaka-mirpur',
    providerServiceId: 'svc-1',
    type: 'slot',
    status: 'confirmed',
    startsAt: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
    attachments: [],
    paymentMethod: 'cash',
    paymentStatus: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

/** Reminders for one of the person's own coming appointments: `?booking=` or the next one. */
export function BookingRemindersCard() {
  const { t, locale, isBangla } = useLocale();
  const now = useNow();
  const wanted = useSearchParams().get('booking');
  const [chosenId, setChosenId] = useState(wanted);
  const [bookings, , bookingsState] = useLiveData<BookingDetails[]>(listUserBookings, {
    empty: [],
    sample: sampleBookings,
  });

  const coming = bookings
    .filter(
      (b) => ['pending', 'confirmed'].includes(b.status) && b.startsAt && Date.parse(b.startsAt) > now
    )
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));
  const booking = coming.find((b) => b.id === chosenId) ?? coming[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {t('booking:bookingReminders.title')}
        </h1>
        <p className="text-sm text-content-secondary">{t('booking:bookingReminders.subtitle')}</p>
      </div>
      <LoadGate state={bookingsState}>
        {booking ? (
          <>
            <div>
              <label
                htmlFor="reminder-booking"
                className="block text-sm font-medium text-content-primary mb-1"
              >
                {t('booking:bookingReminders.appointment')}
              </label>
              <select
                id="reminder-booking"
                value={booking.id}
                onChange={(e) => setChosenId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-stroke-medium bg-app-card px-3 text-base text-content-primary"
              >
                {coming.map((b) => (
                  <option key={b.id} value={b.id}>
                    {[
                      formatDateTime(b.startsAt, isBangla),
                      (isBangla && b.clinicNameBn) || b.clinicNameEn || b.code,
                      b.petName,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </option>
                ))}
              </select>
            </div>
            <ReminderSettings key={booking.id} bookingId={booking.id} scheduledAt={booking.startsAt!} />
          </>
        ) : (
          <EmptyState
            title={t('booking:bookingReminders.none')}
            action={
              <Link
                href={`/${locale}/bookings`}
                className="inline-flex min-h-[48px] items-center px-4 font-semibold text-accent underline"
              >
                {t('booking:myBookings')}
              </Link>
            }
          />
        )}
      </LoadGate>
    </div>
  );
}

function ReminderSettings({ bookingId, scheduledAt }: { bookingId: string; scheduledAt: string }) {
  const { locale } = useLocale();
  const { supabase } = useSession();
  const isBangla = locale === 'bn';

  const [reminders, setReminders] = useState<BookingReminderItem[]>([]);
  const [enable24h, setEnable24h] = useState(true);
  const [enable1h, setEnable1h] = useState(true);
  const [channel, setChannel] = useState<ReminderChannel>('both');
  const channelLabel = (c: ReminderChannel) =>
    c === 'both'
      ? isBangla
        ? 'পুশ + ইন-অ্যাপ'
        : 'Push + In-App'
      : c === 'push'
        ? isBangla
          ? 'শুধু পুশ'
          : 'Push Only'
        : isBangla
          ? 'শুধু ইন-অ্যাপ'
          : 'In-App Only';
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getBookingReminders(supabase, bookingId)
      .then((list) => {
        if (!active) return;
        setReminders(list);
        if (!list.length) return; // Nothing chosen yet, so both stay on
        const isOn = (window: string) =>
          list.some((r) => r.reminderWindow === window && r.status !== 'cancelled');
        setEnable24h(isOn('24h'));
        setEnable1h(isOn('1h'));
        setChannel(list[0]!.channel);
      })
      .catch(() => {
        if (active) setErrorMsg(isBangla ? 'রিমাইন্ডার লোড করা যায়নি।' : 'Could not load reminders.');
      });
    return () => {
      active = false;
    };
  }, [supabase, bookingId, isBangla]);

  const handleSave = async () => {
    if (!enable24h && !enable1h) {
      setErrorMsg(
        isBangla
          ? 'অন্তত একটি রিমাইন্ডার সময় (২৪ ঘণ্টা বা ১ ঘণ্টা) নির্বাচন করুন।'
          : 'Please enable at least one reminder window (24h or 1h).'
      );
      return;
    }
    setIsSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);
    try {
      const updated = await scheduleBookingReminders(supabase, {
        bookingId,
        scheduledAt,
        enable24h,
        enable1h,
        channel,
      });
      setReminders(updated);
      setSavedNotice(true);
    } catch {
      setErrorMsg(isBangla ? 'রিমাইন্ডার সংরক্ষণ করা যায়নি।' : 'Could not save reminders.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelAll = async () => {
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      await cancelBookingReminders(supabase, bookingId);
      setReminders((prev) =>
        prev.map((r) => (r.status === 'pending' ? { ...r, status: 'cancelled' } : r))
      );
      setEnable24h(false);
      setEnable1h(false);
    } catch {
      setErrorMsg(isBangla ? 'রিমাইন্ডার বাতিল করা যায়নি।' : 'Could not cancel reminders.');
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <Card className="p-3 border-danger-line bg-danger-soft">
          <p className="text-sm text-danger">{errorMsg}</p>
        </Card>
      )}

      {savedNotice && (
        <Card className="p-3 border-stroke-medium bg-app-tinted">
          <p className="text-sm text-accent">
            {isBangla
              ? 'বুকিং রিমাইন্ডার আপডেট হয়েছে!'
              : 'Booking reminders updated!'}
          </p>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <h2 className="text-base font-semibold text-content-primary">
          {isBangla ? 'রিমাইন্ডার সেটিংস' : 'Reminder Windows'}
        </h2>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-sm text-content-primary">
            {isBangla ? '২৪ ঘণ্টা আগে' : '24 hours before appointment'}
          </span>
          <input
            type="checkbox"
            checked={enable24h}
            onChange={(e) => setEnable24h(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
        </label>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-sm text-content-primary">
            {isBangla ? '১ ঘণ্টা আগে' : '1 hour before appointment'}
          </span>
          <input
            type="checkbox"
            checked={enable1h}
            onChange={(e) => setEnable1h(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
        </label>

        <div className="pt-2 space-y-2">
          <p className="text-xs font-medium text-content-secondary">
            {isBangla ? 'নোটিফিকেশন মাধ্যম' : 'Notification Channel'}
          </p>
          <div className="flex flex-wrap gap-2">
            {(['both', 'push', 'in_app'] as const).map((c) => (
              <Button
                key={c}
                variant={channel === c ? 'primary' : 'ghost'}
                onClick={() => setChannel(c)}
              >
                {channelLabel(c)}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            {isSaving
              ? isBangla
                ? 'সেভ হচ্ছে...'
                : 'Saving...'
              : isBangla
                ? 'রিমাইন্ডার সেভ করুন'
                : 'Save Reminder Preferences'}
          </Button>
          <Button variant="ghost" onClick={handleCancelAll}>
            {isBangla ? 'রিমাইন্ডার বন্ধ করুন' : 'Mute Reminders'}
          </Button>
        </div>
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-content-primary">
          {isBangla ? 'নির্ধারিত রিমাইন্ডার' : 'Scheduled Reminders'}
        </h2>
        {reminders.map((rem) => (
          <Card
            key={rem.id}
            className="p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium text-content-primary">
                {rem.reminderWindow === '24h'
                  ? isBangla
                    ? '২৪ ঘণ্টা আগে রিমাইন্ডার'
                    : '24-Hour Reminder'
                  : isBangla
                    ? '১ ঘণ্টা আগে রিমাইন্ডার'
                    : '1-Hour Reminder'}
              </p>
              <p className="text-xs text-content-secondary">
                {formatDateTime(rem.remindAt, isBangla)} • {channelLabel(rem.channel)}
              </p>
            </div>
            <Chip
              variant="status"
              statusType={
                rem.status === 'sent'
                  ? 'completed'
                  : rem.status === 'cancelled'
                    ? 'neutral'
                    : 'confirmed'
              }
              label={
                rem.status === 'sent'
                  ? isBangla
                    ? 'পাঠানো হয়েছে'
                    : 'Sent'
                  : rem.status === 'cancelled'
                    ? isBangla
                      ? 'বন্ধ'
                      : 'Muted'
                    : isBangla
                      ? 'নির্ধারিত'
                      : 'Scheduled'
              }
            />
          </Card>
        ))}
      </div>
    </div>
  );
}
