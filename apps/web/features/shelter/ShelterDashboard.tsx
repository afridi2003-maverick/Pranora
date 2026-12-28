'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatDate, formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, MapPin, Phone, House } from '@pranora/ui';
import {
  getMyShelterProfile,
  getShelterCapacity,
  getShelterRescueQueue,
  getShelterActiveCases,
  getShelterAdoptionListings,
  getShelterPendingApplications,
  reviewAnimalReport,
  closeRescueCase,
  decideAdoptionApplication,
  type ShelterProviderRow,
  type AnimalReportRow,
  type RescueCaseRow,
  type AdoptionListingRow,
  type AdoptionApplicationRow,
  type TypedSupabaseClient,
} from '@pranora/api';
import { formatAge } from '../adoption/AdoptionCard';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';
import { CloseCaseOutcomeModal } from '../rescue/CloseCaseOutcomeModal';

// ── Mock Fallback Data ───────────────────────────────────────────────────────

const MOCK_SHELTER: ShelterProviderRow = {
  id: 'sh-dhaka-01',
  owner_user_id: 'usr-1',
  type: 'shelter',
  name_en: 'Dhaka Animal Welfare Sanctuary',
  name_bn: 'ঢাকা প্রাণী কল্যাণ অভয়ারণ্য',
  phone: '+8801711223344',
  email: 'info@dhakashelter.org',
  verification: 'verified',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const MOCK_QUEUE: AnimalReportRow[] = [
  {
    id: 'rep-q1',
    reporter_id: 'usr-rep-1',
    kind: 'injured',
    pet_id: null,
    species: 'dog',
    urgency: 'critical',
    last_seen_at: new Date().toISOString(),
    contact_phone: '+8801811998877',
    description: 'Severely injured stray puppy near Dhanmondi Lake, limping with leg wound.',
    photos: [],
    location: null,
    area_text: 'Dhanmondi 8/A, Dhaka',
    upazila_id: 1,
    district_id: 18,
    status: 'submitted',
    duplicate_of: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 30 * 60000).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'rep-q2',
    reporter_id: 'usr-rep-2',
    kind: 'abandoned',
    pet_id: null,
    species: 'cat',
    urgency: 'high',
    last_seen_at: new Date().toISOString(),
    contact_phone: '+8801711002233',
    description: 'Two abandoned Persian cross kittens in a box near Banani Supermarket.',
    photos: [],
    location: null,
    area_text: 'Banani Block C, Dhaka',
    upazila_id: 1,
    district_id: 18,
    status: 'submitted',
    duplicate_of: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 90 * 60000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const MOCK_CASES: RescueCaseRow[] = [
  {
    id: 'case-01',
    report_id: 'rep-past-1',
    status: 'rescue_in_progress',
    shelter_id: 'sh-dhaka-01',
    assigned_rescuer_id: 'res-01',
    pet_id: 'pet-rec-1',
    outcome: null,
    outcome_note: null,
    closed_at: null,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'case-02',
    report_id: 'rep-past-2',
    status: 'assigned',
    shelter_id: 'sh-dhaka-01',
    assigned_rescuer_id: 'res-02',
    pet_id: null,
    outcome: null,
    outcome_note: null,
    closed_at: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const MOCK_LISTINGS: AdoptionListingRow[] = [
  {
    id: 'adp-01',
    pet_id: 'pet-adp-1',
    posted_by: 'usr-1',
    shelter_id: 'sh-dhaka-01',
    species: 'cat',
    age_months: 6,
    gender: 'female',
    title_bn: 'মায়াবী বিড়াল ছানা মিমি',
    title_en: 'Loving Kitten Mimi',
    description_bn: 'সম্পূর্ণ সুস্থ ও ভ্যাকসিনেটেড বিড়াল ছানা।',
    description_en: 'Vaccinated and playful friendly kitten looking for forever family.',
    photos: [],
    is_vaccinated: true,
    is_neutered: false,
    district_id: 18,
    upazila_id: 1,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'adp-02',
    pet_id: 'pet-adp-2',
    posted_by: 'usr-1',
    shelter_id: 'sh-dhaka-01',
    species: 'dog',
    age_months: 14,
    gender: 'male',
    title_bn: 'দেশি কুকুর টমি',
    title_en: 'Rescued Desi Dog Tommy',
    description_bn: 'সুস্থ ও বুদ্ধিমান পাহারা দিতে সক্ষম।',
    description_en: 'Healthy, loyal desi dog rehabilitated after injury.',
    photos: [],
    is_vaccinated: true,
    is_neutered: true,
    district_id: 18,
    upazila_id: 1,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const MOCK_APPLICATIONS: AdoptionApplicationRow[] = [
  {
    id: 'app-01',
    listing_id: 'adp-01',
    applicant_id: 'usr-applicant-1',
    home_type: 'own_flat',
    has_other_pets: false,
    experience: 'Had cats during childhood for 5 years.',
    reason: 'Looking to adopt a companion cat for my quiet apartment.',
    status: 'submitted',
    reviewed_by: null,
    reviewed_at: null,
    decision_note: null,
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

interface ShelterData {
  shelter: ShelterProviderRow;
  capacity: number | null;
  queue: AnimalReportRow[];
  cases: RescueCaseRow[];
  listings: AdoptionListingRow[];
  applications: AdoptionApplicationRow[];
}

const camel = (status: string) => status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function ShelterDashboard() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const isBn = locale === 'bn';
  const { supabase, isLive } = useSession();

  const [activeTab, setActiveTab] = useState<'queue' | 'cases' | 'listings' | 'applications'>('queue');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [closingCaseId, setClosingCaseId] = useState<string | null>(null);

  const [data, setData, loadState] = useLiveData<ShelterData | null>(
    async (client) => {
      const shelter = await getMyShelterProfile(client);
      if (!shelter) return null;
      const [capacity, queue, cases, listings, applications] = await Promise.all([
        getShelterCapacity(client, shelter.id),
        getShelterRescueQueue(client, shelter.id),
        getShelterActiveCases(client, shelter.id),
        getShelterAdoptionListings(client, shelter.id),
        getShelterPendingApplications(client, shelter.id),
      ]);
      return { shelter, capacity, queue, cases, listings, applications };
    },
    {
      empty: null,
      sample: {
        shelter: MOCK_SHELTER,
        capacity: 50,
        queue: MOCK_QUEUE,
        cases: MOCK_CASES,
        listings: MOCK_LISTINGS,
        applications: MOCK_APPLICATIONS,
      },
    }
  );

  /** Saves a change, then loads everything again. Returns false if it was not saved. */
  const runAction = async (
    id: string,
    save: (client: TypedSupabaseClient) => Promise<unknown>,
    demo: (prev: ShelterData) => ShelterData
  ): Promise<boolean> => {
    setActionInProgress(id);
    setActionError(null);
    try {
      if (isLive) {
        await save(supabase);
        loadState.reload();
      } else {
        setData((prev) => prev && demo(prev));
      }
      return true;
    } catch {
      setActionError(t('common:load.actionFailed'));
      return false;
    } finally {
      setActionInProgress(null);
    }
  };

  const reviewReport = (reportId: string, accept: boolean) =>
    runAction(
      reportId,
      (client) => reviewAnimalReport(client, reportId, accept, accept ? data?.shelter.id : null),
      (prev) => ({ ...prev, queue: prev.queue.filter((r) => r.id !== reportId) })
    );

  const handleDecideApplication = (appId: string, approve: boolean) =>
    runAction(
      appId,
      (client) => decideAdoptionApplication(client, appId, approve),
      (prev) => ({ ...prev, applications: prev.applications.filter((a) => a.id !== appId) })
    );

  if (loadState.status !== 'ready' || !data) {
    return (
      <div className="max-w-6xl mx-auto py-8 px-4 space-y-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('rescue:shelter.dashboard')}</h1>
        <LoadGate state={loadState}>
          <Card className="p-8 text-center space-y-4">
            <p className="text-content-primary">{t('rescue:shelter.none')}</p>
            <Link
              href={`/${locale}/shelter/onboarding`}
              className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-sm font-semibold hover:opacity-90"
            >
              {t('rescue:shelter.register')}
            </Link>
          </Card>
        </LoadGate>
      </div>
    );
  }

  const { shelter, queue, cases, listings, applications } = data;
  const stats = {
    totalCapacity: data.capacity === null ? '—' : formatNumber(data.capacity, locale),
    occupancy: cases.length,
    pendingQueue: queue.length,
    activeCases: cases.length,
    availableListings: listings.filter((l) => l.status === 'available').length,
    pendingApps: applications.length,
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-content-primary">
              {isBn && shelter.name_bn ? shelter.name_bn : shelter.name_en}
            </h1>
            <Chip
              variant="status"
              statusType={
                shelter.verification === 'verified'
                  ? 'confirmed'
                  : ['rejected', 'suspended'].includes(shelter.verification)
                    ? 'emergency'
                    : 'pending'
              }
              label={t(`rescue:shelter.status.${shelter.verification}`)}
            />
          </div>
          <p className="text-sm text-content-secondary mt-1">
            {isBn
              ? 'উদ্ধার তালিকা, চলমান সেবা ও দত্তক আবেদনের সামগ্রিক অবস্থা'
              : 'Overview of rescue queue, active cases, and adoption listings'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => window.location.href = `/${locale}/shelter/rescue-queue`}
          >
            {isBn ? 'রিভিউ কিউ' : 'Review Queue'}
          </Button>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="p-4 bg-danger-soft border border-danger-line rounded-lg text-sm text-danger">
          {actionError}
        </p>
      )}

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'ধারণক্ষমতা' : 'Capacity'}
          </div>
          <div className="text-xl font-bold text-content-primary mt-1">{stats.totalCapacity}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'বর্তমান প্রাণী' : 'Occupancy'}
          </div>
          <div className="text-xl font-bold text-accent mt-1">{formatNumber(stats.occupancy, locale)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'অপেক্ষমাণ রিপোর্ট' : 'Pending Reports'}
          </div>
          <div className="text-xl font-bold text-danger mt-1">{formatNumber(stats.pendingQueue, locale)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'চলমান কেস' : 'Active Cases'}
          </div>
          <div className="text-xl font-bold text-content-primary mt-1">{formatNumber(stats.activeCases, locale)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'দত্তক লিস্টিং' : 'Adoption Listings'}
          </div>
          <div className="text-xl font-bold text-content-primary mt-1">{formatNumber(stats.availableListings, locale)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-xs text-content-secondary font-medium">
            {isBn ? 'দত্তক আবেদন' : 'Applications'}
          </div>
          <div className="text-xl font-bold text-accent mt-1">{formatNumber(stats.pendingApps, locale)}</div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-stroke-subtle gap-2">
        <button
          onClick={() => setActiveTab('queue')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'queue'
              ? 'border-stroke-active text-accent'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          {isBn ? `উদ্ধার তালিকা (${formatNumber(queue.length, 'bn')})` : `Rescue Queue (${queue.length})`}
        </button>
        <button
          onClick={() => setActiveTab('cases')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'cases'
              ? 'border-stroke-active text-accent'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          {isBn ? `চলমান কেস (${formatNumber(cases.length, 'bn')})` : `Active Cases (${cases.length})`}
        </button>
        <button
          onClick={() => setActiveTab('listings')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'listings'
              ? 'border-stroke-active text-accent'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          {isBn ? `দত্তক তালিকা (${formatNumber(listings.length, 'bn')})` : `Adoption Listings (${listings.length})`}
        </button>
        <button
          onClick={() => setActiveTab('applications')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'applications'
              ? 'border-stroke-active text-accent'
              : 'border-transparent text-content-secondary hover:text-content-primary'
          }`}
        >
          {isBn ? `দত্তক আবেদন (${formatNumber(applications.length, 'bn')})` : `Applications (${applications.length})`}
        </button>
      </div>

      {/* Tab 1: Rescue Queue */}
      {activeTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-content-primary">
              {isBn ? 'নতুন উদ্ধার ও প্রাণী রিপোর্ট' : 'Incoming Rescue Reports'}
            </h2>
          </div>
          {queue.length === 0 ? (
            <Card className="p-8 text-center text-content-secondary">
              {isBn ? 'বর্তমানে কোনো অপেক্ষমাণ রিপোর্ট নেই।' : 'No pending reports in the rescue queue right now.'}
            </Card>
          ) : (
            <div className="grid gap-4">
              {queue.map((rep) => (
                <Card key={rep.id} className="p-5 flex flex-col md:flex-row justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Chip
                        variant="status"
                        statusType={rep.urgency === 'critical' ? 'emergency' : 'pending'}
                        label={t(`dash-work:rescuer.urgency.${rep.urgency}`)}
                      />
                      <span className="font-semibold text-content-primary capitalize">
                        {t(`pets:species.${rep.species}`)} • {t(`rescue:report.types.${rep.kind}`)}
                      </span>
                      <span className="text-xs text-content-secondary">
                        {formatDateTime(rep.created_at, locale)}
                      </span>
                    </div>
                    <p className="text-sm text-content-primary">{rep.description}</p>
                    <div className="text-xs text-content-secondary">
                      <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {rep.area_text || (isBn ? 'এলাকা জানা নেই' : 'Unknown area')} • <Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {rep.contact_phone || (isBn ? 'ফোন নম্বর নেই' : 'No phone')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <Button
                      variant="secondary"
                      onClick={() => reviewReport(rep.id, false)}
                      disabled={actionInProgress === rep.id}
                    >
                      {isBn ? 'বাতিল' : 'Decline'}
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => reviewReport(rep.id, true)}
                      disabled={actionInProgress === rep.id}
                    >
                      {actionInProgress === rep.id
                        ? (isBn ? 'গ্রহণ হচ্ছে...' : 'Admitting...')
                        : (isBn ? 'শেল্টারে গ্রহণ করুন' : 'Admit to Shelter')}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Active Cases */}
      {activeTab === 'cases' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-content-primary">
              {isBn ? 'শেল্টারের চলমান উদ্ধার কেস' : 'Shelter Rescue Cases'}
            </h2>
          </div>
          {cases.length === 0 ? (
            <Card className="p-8 text-center text-content-secondary">
              {isBn ? 'শেল্টারে বর্তমানে কোনো সক্রিয় উদ্ধার কেস নেই।' : 'No active rescue cases currently in shelter care.'}
            </Card>
          ) : (
            <div className="grid gap-4">
              {cases.map((c) => (
                <Card key={c.id} className="p-5 flex flex-col md:flex-row justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-content-primary">{isBn ? 'কেস' : 'Case'} #{c.id.slice(0, 8)}</span>
                      <Chip
                        variant="status"
                        statusType="confirmed"
                        label={t(`rescue:caseStatus.${camel(c.status)}`)}
                      />
                    </div>
                    <div className="text-xs text-content-secondary">
                      {isBn ? 'রিপোর্ট' : 'Report'} #{c.report_id.slice(0, 8)} • {isBn ? 'শুরু:' : 'Started:'} {formatDate(c.created_at, locale)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <Button variant="secondary" onClick={() => router.push(`/${locale}/rescue/cases/${c.id}`)}>
                      {t('rescue:case.open')}
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => setClosingCaseId(c.id)}
                      disabled={actionInProgress === c.id}
                    >
                      {actionInProgress === c.id
                        ? (isBn ? 'সম্পন্ন হচ্ছে...' : 'Closing...')
                        : (isBn ? 'কেস সম্পন্ন করুন' : 'Close Case')}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Adoption Listings */}
      {activeTab === 'listings' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-content-primary">
              {isBn ? 'শেল্টারের দত্তক তালিকা' : 'Shelter Adoption Listings'}
            </h2>
            <Button
              variant="primary"
              onClick={() => router.push(`/${locale}/adoption/create`)}
            >
              {isBn ? '+ নতুন লিস্টিং' : '+ Add Listing'}
            </Button>
          </div>
          {listings.length === 0 ? (
            <Card className="p-8 text-center text-content-secondary">
              {isBn ? 'কোনো সক্রিয় দত্তক লিস্টিং নেই।' : 'No active adoption listings.'}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {listings.map((item) => (
                <Card key={item.id} className="p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-semibold text-content-primary">
                        {isBn && item.title_bn ? item.title_bn : item.title_en}
                      </h3>
                      <div className="text-xs text-content-secondary capitalize">
                        {t(`pets:species.${item.species}`)} • {t(`pets:gender.${item.gender}`)} • {formatAge(item.age_months, locale === 'bn')}
                      </div>
                    </div>
                    <Chip
                      variant="status"
                      statusType={item.status === 'available' ? 'confirmed' : 'neutral'}
                      label={t(`adoption:listing.status.${item.status}`)}
                    />
                  </div>
                  <p className="text-xs text-content-secondary line-clamp-2">
                    {isBn && item.description_bn ? item.description_bn : item.description_en}
                  </p>
                  <div className="flex gap-2 text-xs">
                    {item.is_vaccinated && <span className="bg-app-tinted text-accent px-2 py-0.5 rounded">{isBn ? 'টিকা দেওয়া' : 'Vaccinated'}</span>}
                    {item.is_neutered && <span className="bg-app-tinted text-accent px-2 py-0.5 rounded">{isBn ? 'বন্ধ্যাকরণ করা' : 'Neutered'}</span>}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Applications */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-content-primary">
              {isBn ? 'গৃহীত দত্তক আবেদনসমূহ' : 'Adoption Applications'}
            </h2>
          </div>
          {applications.length === 0 ? (
            <Card className="p-8 text-center text-content-secondary">
              {isBn ? 'আপনার লিস্টিংয়ের জন্য কোনো অপেক্ষমাণ আবেদন নেই।' : 'No pending applications received.'}
            </Card>
          ) : (
            <div className="grid gap-4">
              {applications.map((app) => (
                <Card key={app.id} className="p-5 flex flex-col md:flex-row justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-content-primary">
                        {isBn ? 'আবেদনকারী:' : 'Applicant:'} {app.applicant_id.slice(0, 8)}
                      </span>
                      <Chip
                        variant="status"
                        statusType="pending"
                        label={t(`adoption:application.status.${camel(app.status)}`)}
                      />
                    </div>
                    <div className="text-sm text-content-primary">
                      <strong>{isBn ? 'কারণ:' : 'Reason:'}</strong> {app.reason}
                    </div>
                    <div className="text-xs text-content-secondary">
                      <House className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {t(`adoption:application.homeType.${app.home_type}`)} • {isBn ? 'অন্য পোষা প্রাণী:' : 'Other pets:'} {app.has_other_pets ? (isBn ? 'আছে' : 'Yes') : (isBn ? 'নেই' : 'No')}
                      {app.experience && ` • ${isBn ? 'অভিজ্ঞতা' : 'Experience'}: ${app.experience}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <Button
                      variant="secondary"
                      onClick={() => handleDecideApplication(app.id, false)}
                      disabled={actionInProgress === app.id}
                    >
                      {isBn ? 'বাতিল' : 'Reject'}
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => handleDecideApplication(app.id, true)}
                      disabled={actionInProgress === app.id}
                    >
                      {isBn ? 'অনুমোদন করুন' : 'Approve'}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {closingCaseId && (
        <CloseCaseOutcomeModal
          isOpen
          caseId={closingCaseId}
          isSubmitting={actionInProgress === closingCaseId}
          onClose={() => setClosingCaseId(null)}
          onSubmit={async ({ case_id, outcome, note, pet_id }) => {
            const saved = await runAction(
              case_id,
              (client) => closeRescueCase(client, case_id, outcome, note, pet_id),
              (prev) => ({ ...prev, cases: prev.cases.filter((c) => c.id !== case_id) })
            );
            return saved ? { success: true } : { error: t('common:load.actionFailed') };
          }}
        />
      )}
    </div>
  );
}
