'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  getMyClinic,
  listProviderBookings,
  confirmBooking,
  startConsultation,
  completeBooking,
  getProviderDashboardSummary,
  getProviderSerialQueue,
  type ProviderRow,
  type ProviderLocationRow,
  type ProviderDashboardStats,
  type SerialQueueItem,
  type TypedSupabaseClient,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';
import { bookingErrorKey, formatTime, toDhakaDate } from '../../lib/booking';
import { NoClinicNotice } from './NoClinicNotice';

// ─── Mock Data ───────────────────────────────────────────────────────────────

const MOCK_PROFILE: ProviderRow = {
  id: 'prov-001',
  owner_user_id: 'user-001',
  type: 'vet_clinic',
  name_en: 'Dr. Amina Begum Vet Clinic',
  name_bn: 'ডাঃ আমিনা বেগম পশু ক্লিনিক',
  description_en: 'Experienced veterinarian with 12 years in small animal care.',
  description_bn: 'ছোট পশু যত্নে ১২ বছরের অভিজ্ঞ পশুচিকিৎসক।',
  logo_url: null,
  phone: '+8801711000111',
  whatsapp: null,
  email: 'amina@vetcare.bd',
  website: null,
  trade_license_no: 'TRAD-123456',
  is_government: false,
  verification: 'verified',
  rating_avg: 4.8,
  rating_count: 32,
  created_at: '2024-01-15T09:00:00Z',
  updated_at: '2024-01-15T09:00:00Z',
};

const MOCK_LOCATION: ProviderLocationRow = {
  id: 'loc-001',
  provider_id: 'prov-001',
  name_en: 'PranoraCare Clinic – Dhanmondi',
  name_bn: 'প্রানোরাকেয়ার ক্লিনিক – ধানমন্ডি',
  address_en: '12/A Satmasjid Road, Dhanmondi, Dhaka-1209',
  address_bn: '১২/এ সাতমসজিদ রোড, ধানমন্ডি, ঢাকা-১২০৯',
  upazila_id: 1,
  phone: '+8801711000222',
  is_24h: false,
  has_emergency: true,
  offers_home_visit: false,
  home_visit_radius_km: null,
  species_treated: ['cat', 'dog'],
  photos: [],
  cancel_cutoff_hours: 2,
  is_active: true,
  created_at: '2024-01-15T09:00:00Z',
  updated_at: '2024-01-15T09:00:00Z',
};

const MOCK_STATS: ProviderDashboardStats = {
  todayAppointmentsCount: 14,
  activeSerialsCount: 11,
  currentServingSerial: 7,
  pendingRequestsCount: 3,
  completedTodayCount: 6,
  todayRevenue: 8750,
};

interface ScheduleItem {
  id: string;
  code: string;
  petName: string;
  ownerName: string;
  service: string;
  startsAt: string;
  status: string;
}

const MOCK_SCHEDULE: ScheduleItem[] = [
  { id: 'b1', code: 'PB-20240120-001', petName: 'Moti', ownerName: 'Rahela Khanam', service: 'Wellness Check', startsAt: '09:00', status: 'completed' },
  { id: 'b2', code: 'PB-20240120-002', petName: 'Bilu', ownerName: 'Karim Uddin', service: 'Vaccination', startsAt: '10:00', status: 'completed' },
  { id: 'b3', code: 'PB-20240120-003', petName: 'Sona', ownerName: 'Nasrin Akter', service: 'Surgery Consult', startsAt: '11:00', status: 'in_progress' },
  { id: 'b4', code: 'PB-20240120-004', petName: 'Tiger', ownerName: 'Sumon Hossain', service: 'Dental Cleaning', startsAt: '12:30', status: 'confirmed' },
  { id: 'b5', code: 'PB-20240120-005', petName: 'Lali', ownerName: 'Farida Begum', service: 'Grooming', startsAt: '14:00', status: 'confirmed' },
  { id: 'b6', code: 'PB-20240120-006', petName: 'Rocky', ownerName: 'Tanvir Ahmed', service: 'X-Ray', startsAt: '15:30', status: 'pending' },
  { id: 'b7', code: 'PB-20240120-007', petName: 'Mimi', ownerName: 'Shirin Sultana', service: 'Follow-up', startsAt: '16:00', status: 'pending' },
];

const MOCK_SERIALS: SerialQueueItem[] = [
  { serialNo: 5, bookingId: 'b0000000-0000-0000-0000-000000000001', code: 'SQ-005', patientName: 'Biru', species: 'Cat', status: 'completed', estimatedTime: '08:45 AM' },
  { serialNo: 6, bookingId: 'b0000000-0000-0000-0000-000000000002', code: 'SQ-006', patientName: 'Kalu', species: 'Dog', status: 'completed', estimatedTime: '09:20 AM' },
  { serialNo: 7, bookingId: 'b0000000-0000-0000-0000-000000000003', code: 'SQ-007', patientName: 'Moti', species: 'Cat', status: 'serving', estimatedTime: '10:15 AM' },
  { serialNo: 8, bookingId: 'b0000000-0000-0000-0000-000000000004', code: 'SQ-008', patientName: 'Tiger', species: 'Dog', status: 'waiting', estimatedTime: '10:45 AM' },
  { serialNo: 9, bookingId: 'b0000000-0000-0000-0000-000000000005', code: 'SQ-009', patientName: 'Lali', species: 'Cat', status: 'waiting', estimatedTime: '11:15 AM' },
  { serialNo: 10, bookingId: 'b0000000-0000-0000-0000-000000000006', code: 'SQ-010', patientName: 'Rocky', species: 'Dog', status: 'waiting', estimatedTime: '11:45 AM' },
  { serialNo: 11, bookingId: 'b0000000-0000-0000-0000-000000000007', code: 'SQ-011', patientName: 'Sona', species: 'Cat', status: 'waiting', estimatedTime: '12:15 PM' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const STATUS_CHIP_MAP: Record<string, 'pending' | 'confirmed' | 'completed' | 'neutral' | 'emergency'> = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'confirmed',
  completed: 'completed',
  cancelled_by_owner: 'neutral',
  cancelled_by_provider: 'neutral',
  no_show: 'emergency',
};

interface DashboardData {
  profile: ProviderRow;
  location: ProviderLocationRow;
  stats: ProviderDashboardStats;
  serials: SerialQueueItem[];
  schedule: ScheduleItem[];
}

type TabKey = 'schedule' | 'serials' | 'bookings' | 'info';

// ─── Component ───────────────────────────────────────────────────────────────

export function ProviderDashboard() {
  const { locale } = useLocale();
  const isBangla = locale === 'bn';
  const { supabase, isLive } = useSession();
  const { t: tr } = useLocale();

  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [data, setData, loadState] = useLiveData<DashboardData | null>(
    async (client) => {
      const clinic = await getMyClinic(client);
      if (!clinic) return null;
      const locationId = clinic.location.id;
      const [stats, serials, bookings] = await Promise.all([
        getProviderDashboardSummary(client, locationId),
        getProviderSerialQueue(client, locationId),
        listProviderBookings(client, locationId, { date: toDhakaDate(new Date()) }),
      ]);
      return {
        profile: clinic.provider,
        location: clinic.location,
        stats,
        serials,
        schedule: bookings.map((b) => ({
          id: b.id,
          code: b.code,
          petName: b.petName ?? '—',
          ownerName: b.ownerName ?? '—',
          service: (isBangla ? b.serviceNameBn : null) ?? b.serviceNameEn ?? '—',
          startsAt: b.startsAt ? formatTime(b.startsAt, isBangla) : '—',
          status: b.status,
        })),
      };
    },
    {
      empty: null,
      sample: {
        profile: MOCK_PROFILE,
        location: MOCK_LOCATION,
        stats: MOCK_STATS,
        serials: MOCK_SERIALS,
        schedule: MOCK_SCHEDULE,
      },
      deps: [isBangla],
    }
  );

  const t = {
    title: isBangla ? 'প্রদানকারী ড্যাশবোর্ড' : 'Provider Dashboard',
    tabs: {
      schedule: isBangla ? 'আজকের সময়সূচী' : "Today's Schedule",
      serials: isBangla ? 'লাইভ সিরিয়াল' : 'Live Serial Queue',
      bookings: isBangla ? 'সব বুকিং' : 'All Bookings',
      info: isBangla ? 'ক্লিনিক তথ্য' : 'Clinic Info',
    },
    stats: {
      todayAppts: isBangla ? 'আজকের অ্যাপয়েন্টমেন্ট' : "Today's Appointments",
      activeSerials: isBangla ? 'সক্রিয় সিরিয়াল' : 'Active Serials',
      nowServing: isBangla ? 'এখন সেবা দেওয়া হচ্ছে' : 'Now Serving',
      pending: isBangla ? 'অপেক্ষামান' : 'Pending',
      completed: isBangla ? 'সম্পন্ন' : 'Completed Today',
      revenue: isBangla ? 'আজকের আয়' : "Today's Revenue",
    },
    serials: {
      nowServingLabel: isBangla ? 'এখন সেবা' : 'Now Serving',
      callNext: isBangla ? 'পরবর্তী ডাকুন' : 'Call Next Serial',
      waiting: isBangla ? 'অপেক্ষামান' : 'Waiting',
      serving: isBangla ? 'সেবা চলছে' : 'Serving',
      done: isBangla ? 'সম্পন্ন' : 'Done',
      noSerials: isBangla ? 'আজ কোনো সিরিয়াল নেই' : 'No serials today',
      serial: isBangla ? 'সিরিয়াল' : 'Serial',
    },
    schedule: {
      patient: isBangla ? 'রোগী' : 'Patient',
      service: isBangla ? 'সেবা' : 'Service',
      time: isBangla ? 'সময়' : 'Time',
      status: isBangla ? 'অবস্থা' : 'Status',
      actions: isBangla ? 'পদক্ষেপ' : 'Actions',
      noSchedule: isBangla ? 'আজকে কোনো সময়সূচী নেই' : 'No appointments scheduled today',
    },
    info: {
      clinicName: isBangla ? 'ক্লিনিকের নাম' : 'Clinic Name',
      address: isBangla ? 'ঠিকানা' : 'Address',
      phone: isBangla ? 'ফোন' : 'Phone',
      verification: isBangla ? 'যাচাইকরণ' : 'Verification',
      serialEnabled: isBangla ? 'সিরিয়াল চালু' : 'Serial Queue',
      verified: isBangla ? 'যাচাইকৃত ✓' : 'Verified ✓',
      pending: isBangla ? 'অপেক্ষামান' : 'Pending',
      enabled: isBangla ? 'সক্রিয়' : 'Enabled',
      disabled: isBangla ? 'নিষ্ক্রিয়' : 'Disabled',
    },
    viewFullBookings: isBangla ? 'সম্পূর্ণ বুকিং ম্যানেজার দেখুন' : 'View Full Booking Manager',
  };

  if (loadState.status !== 'ready' || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <h1 className="text-2xl font-bold text-content-primary">{t.title}</h1>
        <LoadGate state={loadState}>
          <NoClinicNotice />
        </LoadGate>
      </div>
    );
  }

  const { profile, location, stats, serials, schedule } = data;
  const nowServing = serials.find((s) => s.status === 'serving')?.serialNo ?? null;
  const nextInLine = serials.find((s) => s.status === 'waiting');

  /** Saves a change, then loads the day again so every number matches the database. */
  async function runAction(
    id: string,
    save: (client: TypedSupabaseClient) => Promise<unknown>,
    demo: (prev: DashboardData) => DashboardData
  ) {
    setBusyId(id);
    setActionError(null);
    try {
      if (isLive) await save(supabase);
      else setData((prev) => prev && demo(prev));
    } catch (err) {
      setActionError(tr(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`));
    } finally {
      if (isLive) loadState.reload();
      setBusyId(null);
    }
  }

  function changeStatus(id: string, status: 'confirmed' | 'in_progress' | 'completed') {
    const save = { confirmed: confirmBooking, in_progress: startConsultation, completed: completeBooking }[status];
    return runAction(
      id,
      (client) => save(client, id),
      (prev) => ({
        ...prev,
        schedule: prev.schedule.map((b) => (b.id === id ? { ...b, status } : b)),
      })
    );
  }

  /** Finishes the pet being seen now and starts the next one in line. */
  function handleCallNext() {
    if (!nextInLine) return;
    const serving = serials.find((s) => s.status === 'serving');
    return runAction(
      nextInLine.bookingId,
      async (client) => {
        if (serving) await completeBooking(client, serving.bookingId);
        const booking = schedule.find((b) => b.id === nextInLine.bookingId);
        if (booking?.status === 'pending') await confirmBooking(client, nextInLine.bookingId);
        await startConsultation(client, nextInLine.bookingId);
      },
      (prev) => ({
        ...prev,
        serials: prev.serials.map((s) =>
          s.bookingId === nextInLine.bookingId
            ? { ...s, status: 'serving' as const }
            : s.status === 'serving'
              ? { ...s, status: 'completed' as const }
              : s
        ),
      })
    );
  }

  // ── KPI Stats Bar ──────────────────────────────────────────────────────────
  const kpiCards = [
    { label: t.stats.todayAppts, value: stats.todayAppointmentsCount },
    { label: t.stats.activeSerials, value: stats.activeSerialsCount },
    { label: t.stats.nowServing, value: nowServing ? `#${nowServing}` : '—' },
    { label: t.stats.pending, value: stats.pendingRequestsCount },
    { label: t.stats.completed, value: stats.completedTodayCount },
    { label: t.stats.revenue, value: `৳${stats.todayRevenue.toLocaleString('en-BD')}` },
  ];

  // ── Tab content ────────────────────────────────────────────────────────────

  function renderSchedule() {
    if (schedule.length === 0) {
      return <p className="text-center text-content-secondary py-10">{t.schedule.noSchedule}</p>;
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-app-elevated text-left text-content-secondary uppercase text-xs">
              <th className="px-4 py-3">{t.schedule.time}</th>
              <th className="px-4 py-3">{t.schedule.patient}</th>
              <th className="px-4 py-3">{t.schedule.service}</th>
              <th className="px-4 py-3">{t.schedule.status}</th>
              <th className="px-4 py-3">{t.schedule.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stroke-subtle">
            {schedule.map((b) => (
              <tr key={b.id} className="hover:bg-app-elevated">
                <td className="px-4 py-3 font-mono font-semibold text-content-primary">{b.startsAt}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-content-primary">{b.petName}</div>
                  <div className="text-xs text-content-secondary">{b.ownerName}</div>
                </td>
                <td className="px-4 py-3 text-content-secondary">{b.service}</td>
                <td className="px-4 py-3">
                  <Chip
                    variant="status"
                    label={tr(`booking:status.${b.status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`)}
                    statusType={STATUS_CHIP_MAP[b.status] ?? 'neutral'}
                  />
                </td>
                <td className="px-4 py-3">
                  {b.status === 'pending' && (
                    <Button size="sm" variant="secondary" disabled={busyId !== null} onClick={() => changeStatus(b.id, 'confirmed')}>
                      {isBangla ? 'নিশ্চিত করুন' : 'Confirm'}
                    </Button>
                  )}
                  {b.status === 'confirmed' && (
                    <Button size="sm" variant="primary" disabled={busyId !== null} onClick={() => changeStatus(b.id, 'in_progress')}>
                      {isBangla ? 'শুরু করুন' : 'Start'}
                    </Button>
                  )}
                  {b.status === 'in_progress' && (
                    <Button size="sm" variant="secondary" disabled={busyId !== null} onClick={() => changeStatus(b.id, 'completed')}>
                      {isBangla ? 'সম্পন্ন' : 'Complete'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderSerialQueue() {
    if (serials.length === 0) {
      return (
        <div className="py-16 text-center">
          <p className="text-5xl mb-4">🎫</p>
          <p className="text-content-secondary text-lg">{t.serials.noSerials}</p>
        </div>
      );
    }
    const servingItem = serials.find((s) => s.status === 'serving');
    const waitingItems = serials.filter((s) => s.status === 'waiting');
    const doneItems = serials.filter((s) => s.status === 'completed');
    const hasNext = waitingItems.length > 0;

    return (
      <div className="space-y-6">
        {/* Now Serving Display */}
        <div className="flex flex-col sm:flex-row items-center gap-6 p-6 bg-app-tinted rounded-2xl border border-stroke-medium">
          <div className="text-center">
            <div className="text-xs font-semibold text-accent uppercase tracking-wide mb-1">
              {t.serials.nowServingLabel}
            </div>
            <div className="text-7xl font-black text-accent">
              {nowServing ? `#${nowServing}` : '—'}
            </div>
            {servingItem && (
              <div className="text-sm text-accent mt-1">{servingItem.patientName} ({servingItem.species})</div>
            )}
          </div>
          <div className="flex flex-col gap-3 flex-1 items-center sm:items-end">
            <Button
              variant="primary"
              size="lg"
              onClick={handleCallNext}
              disabled={!hasNext || busyId !== null}
            >
              {t.serials.callNext}{nextInLine ? ` #${nextInLine.serialNo}` : ''}
            </Button>
            <div className="flex gap-4 text-sm text-content-secondary">
              <span>⏳ {waitingItems.length} {t.serials.waiting}</span>
              <span>✅ {doneItems.length} {t.serials.done}</span>
            </div>
          </div>
        </div>

        {/* Serial List */}
        <div className="space-y-2">
          {serials.map((s) => {
            const isServing = s.status === 'serving';
            const isDone = s.status === 'completed';
            const bgCls = isServing
              ? 'bg-app-tinted border-stroke-medium'
              : isDone
              ? 'bg-app-elevated border-stroke-subtle'
              : 'bg-warning-soft border-warning-line';
            const badgeCls = isServing
              ? 'bg-green-600 text-white'
              : isDone
              ? 'bg-app-elevated text-content-primary'
              : 'bg-warning-solid text-white';
            const statusLabel = isServing
              ? t.serials.serving
              : isDone
              ? t.serials.done
              : t.serials.waiting;

            return (
              <div
                key={s.bookingId}
                className={`flex items-center gap-4 px-4 py-3 rounded-xl border ${bgCls}`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${badgeCls}`}>
                  {s.serialNo}
                </div>
                <div className="flex-1">
                  <div className={`font-medium ${isDone ? 'text-content-secondary line-through' : 'text-content-primary'}`}>
                    {s.patientName}
                  </div>
                  <div className="text-xs text-content-secondary">{t.serials.serial} #{s.serialNo} · {s.species} · {s.code}</div>
                </div>
                <span className="text-xs font-semibold text-content-secondary">{statusLabel}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  function renderBookings() {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4">
        <p className="text-5xl">📋</p>
        <p className="text-content-secondary text-lg font-medium">
          {isBangla ? 'সম্পূর্ণ বুকিং ম্যানেজার' : 'Full Booking Manager'}
        </p>
        <p className="text-sm text-content-secondary">
          {isBangla
            ? 'সব বুকিং দেখতে এবং পরিচালনা করতে নিচের বোতামে ক্লিক করুন'
            : 'Click below to view and manage all your bookings'}
        </p>
        <a href={`/${locale}/provider/bookings`}>
          <Button variant="primary" size="lg">
            {t.viewFullBookings}
          </Button>
        </a>
      </div>
    );
  }

  function renderClinicInfo() {
    const displayName = isBangla ? (location.name_bn ?? location.name_en) : location.name_en;
    const displayAddress = isBangla ? (location.address_bn ?? location.address_en) : location.address_en;
    const isVerified = profile.verification === 'verified';

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-2">
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">{t.info.clinicName}</div>
          <div className="font-semibold text-content-primary">{displayName}</div>
        </div>
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">{t.info.address}</div>
          <div className="text-content-primary">{displayAddress}</div>
        </div>
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">{t.info.phone}</div>
          <div className="text-content-primary font-mono">{location.phone ?? profile.phone}</div>
        </div>
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">{t.info.verification}</div>
          <Chip
            variant="status"
            label={isVerified ? t.info.verified : t.info.pending}
            statusType={isVerified ? 'completed' : 'pending'}
          />
        </div>
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">{isBangla ? 'জরুরী সেবা' : 'Emergency Service'}</div>
          <Chip
            variant="status"
            label={location.has_emergency ? (isBangla ? 'চালু' : 'Available') : (isBangla ? 'বন্ধ' : 'Unavailable')}
            statusType={location.has_emergency ? 'confirmed' : 'neutral'}
          />
        </div>
        <div>
          <div className="text-xs text-content-secondary uppercase tracking-wide mb-1">
            {isBangla ? 'বর্তমান সিরিয়াল' : 'Current Serial'}
          </div>
          <div className="text-2xl font-bold text-accent">{nowServing ? `#${nowServing}` : '—'}</div>
        </div>
      </div>
    );
  }

  const TABS: { key: TabKey; label: string }[] = [
    { key: 'schedule', label: t.tabs.schedule },
    { key: 'serials', label: t.tabs.serials },
    { key: 'bookings', label: t.tabs.bookings },
    { key: 'info', label: t.tabs.info },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t.title}</h1>
          <p className="text-sm text-content-secondary">
            {isBangla ? profile.name_bn ?? profile.name_en : profile.name_en}
          </p>
        </div>
        <Chip
          variant="status"
          label={profile.verification === 'verified' ? t.info.verified : t.info.pending}
          statusType={profile.verification === 'verified' ? 'completed' : 'pending'}
        />
      </div>

      {actionError && (
        <p role="alert" className="p-4 bg-danger-soft border border-danger-line rounded-xl text-danger text-sm">
          {actionError}
        </p>
      )}

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpiCards.map((card) => (
          <Card key={card.label} className="p-4 text-center">
            <div
              className="text-2xl font-black"
            >
              {card.value}
            </div>
            <div className="text-xs text-content-secondary mt-1 leading-tight">{card.label}</div>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Card className="overflow-hidden">
        {/* Tab Bar */}
        <div className="flex border-b border-stroke-subtle overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.key
                  ? 'border-b-2 border-stroke-active text-content-primary'
                  : 'text-content-secondary hover:text-content-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === 'schedule' && renderSchedule()}
          {activeTab === 'serials' && renderSerialQueue()}
          {activeTab === 'bookings' && renderBookings()}
          {activeTab === 'info' && renderClinicInfo()}
        </div>
      </Card>
    </div>
  );
}
