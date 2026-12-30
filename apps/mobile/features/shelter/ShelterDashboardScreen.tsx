import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDate, formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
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
import { EmptyCard, RecordCard, StatGrid } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useListingText } from '../adoption/common';
import { Btn, Choices, Page, StatusTag, Txt } from '../payments/kit';
import { IconLine, UrgencyTag } from '../rescue/CaseCard';
import { CloseCaseOutcomeModal } from '../rescue/CloseCaseOutcomeModal';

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
    id: 'rep-m1',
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
    district_id: 1,
    status: 'submitted',
    duplicate_of: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date(Date.now() - 30 * 60000).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const MOCK_CASES: RescueCaseRow[] = [
  {
    id: 'case-m1',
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
];

const MOCK_LISTINGS: AdoptionListingRow[] = [
  {
    id: 'adp-m1',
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
    district_id: 1,
    upazila_id: 1,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const MOCK_APPLICATIONS: AdoptionApplicationRow[] = [
  {
    id: 'app-m1',
    listing_id: 'adp-m1',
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

const camel = (status: string) =>
  status.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function ShelterDashboardScreen() {
  const { t, locale } = useLocale();
  const text = useListingText();
  const router = useRouter();
  const isBn = locale === 'bn';
  const [activeTab, setActiveTab] = useState<'queue' | 'cases' | 'listings' | 'applications'>(
    'queue'
  );
  const [busy, setBusy] = useState(false);
  const [closingCaseId, setClosingCaseId] = useState<string | null>(null);

  const [data, state] = useLiveData<ShelterData | null>(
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

  if (state.status !== 'ready' || !data) {
    return (
      <LoadGate state={state}>
        <AppStateView
          title={t('rescue:shelter.none')}
          actionTitle={t('rescue:shelter.register')}
          onAction={() => router.navigate('/shelter/onboarding' as never)}
        />
      </LoadGate>
    );
  }
  const { shelter, capacity, queue, cases, listings, applications } = data;

  /** Saves a change and loads everything again. */
  const run = async (change: (client: TypedSupabaseClient) => Promise<unknown>) => {
    setBusy(true);
    const result = await state.save(async (client) => void (await change(client)));
    setBusy(false);
    return result;
  };
  const runOrAlert = async (change: (client: TypedSupabaseClient) => Promise<unknown>) => {
    const { error } = await run(change);
    if (error) Alert.alert(error);
  };
  const confirmThen = (
    title: string,
    action: string,
    change: (client: TypedSupabaseClient) => Promise<unknown>
  ) =>
    Alert.alert(title, undefined, [
      { text: t('dash-work:common.cancel'), style: 'cancel' },
      { text: action, style: 'destructive', onPress: () => void runOrAlert(change) },
    ]);

  const handleAdmitReport = (id: string) =>
    runOrAlert((c) => reviewAnimalReport(c, id, true, shelter.id));
  const handleDeclineReport = (id: string) =>
    confirmThen(
      isBn ? 'রিপোর্টটি বাতিল করবেন?' : 'Decline this report?',
      isBn ? 'বাতিল' : 'Decline',
      (c) => reviewAnimalReport(c, id, false)
    );
  const handleDecideApplication = (id: string, approve: boolean) =>
    approve
      ? runOrAlert((c) => decideAdoptionApplication(c, id, true))
      : confirmThen(
          isBn ? 'আবেদনটি বাতিল করবেন?' : 'Reject this application?',
          isBn ? 'বাতিল' : 'Reject',
          (c) => decideAdoptionApplication(c, id, false)
        );

  const tabs = {
    queue: [isBn ? 'উদ্ধার তালিকা' : 'Rescue Queue', queue.length],
    cases: [isBn ? 'চলমান কেস' : 'Active Cases', cases.length],
    listings: [isBn ? 'দত্তক তালিকা' : 'Adoption Listings', listings.length],
    applications: [isBn ? 'দত্তক আবেদন' : 'Applications', applications.length],
  } as const;

  return (
    <Page
      title={isBn && shelter.name_bn ? shelter.name_bn : shelter.name_en}
      subtitle={
        isBn
          ? 'উদ্ধার তালিকা, চলমান সেবা ও দত্তক আবেদনের সামগ্রিক অবস্থা'
          : 'Overview of rescue queue, active cases, and adoption listings'
      }
    >
      <StatusTag
        status=""
        tone={
          shelter.verification === 'verified'
            ? 'confirmed'
            : ['rejected', 'suspended'].includes(shelter.verification)
              ? 'danger'
              : 'pending'
        }
        label={t(`rescue:shelter.status.${shelter.verification}`)}
      />
      <Txt tone="textSecondary">{[shelter.phone, shelter.email].filter(Boolean).join(' · ')}</Txt>
      <Btn
        kind="secondary"
        label={isBn ? 'রিভিউ কিউ' : 'Review Queue'}
        onPress={() => router.navigate('/shelter/rescue-queue' as never)}
      />

      <StatGrid
        stats={[
          {
            key: 'capacity',
            icon: 'home',
            label: isBn ? 'ধারণক্ষমতা' : 'Capacity',
            value: capacity,
          },
          {
            key: 'occupancy',
            icon: 'paw',
            label: isBn ? 'বর্তমান প্রাণী' : 'Occupancy',
            value: cases.length,
          },
          {
            key: 'pending',
            icon: 'emergency',
            label: isBn ? 'অপেক্ষমাণ রিপোর্ট' : 'Pending Reports',
            value: queue.length,
            tone: queue.length > 0 ? 'danger' : 'default',
          },
          {
            key: 'cases',
            icon: 'rescue',
            label: isBn ? 'চলমান কেস' : 'Active Cases',
            value: cases.length,
          },
          {
            key: 'listings',
            icon: 'heart',
            label: isBn ? 'দত্তক লিস্টিং' : 'Adoption Listings',
            value: listings.filter(({ status }) => status === 'available').length,
          },
          {
            key: 'applications',
            icon: 'clipboard',
            label: isBn ? 'দত্তক আবেদন' : 'Applications',
            value: applications.length,
          },
        ]}
      />

      <Choices
        value={activeTab}
        onChange={setActiveTab}
        options={(['queue', 'cases', 'listings', 'applications'] as const).map((id) => ({
          id,
          label: `${tabs[id][0]} (${formatNumber(tabs[id][1], locale)})`,
        }))}
      />

      {activeTab === 'queue' && (
        <AppSection title={isBn ? 'নতুন উদ্ধার ও প্রাণী রিপোর্ট' : 'Incoming Rescue Reports'}>
          {queue.length === 0 && (
            <EmptyCard
              title={
                isBn
                  ? 'বর্তমানে কোনো অপেক্ষমাণ রিপোর্ট নেই।'
                  : 'No pending reports in the rescue queue right now.'
              }
            />
          )}
          {queue.map((report) => (
            <RecordCard
              key={report.id}
              title={`${t(`pets:species.${report.species}`)} · ${t(`rescue:report.types.${report.kind}`)}`}
              chip={<UrgencyTag urgency={report.urgency} />}
              actions={
                <>
                  <Btn
                    label={isBn ? 'শেল্টারে গ্রহণ করুন' : 'Admit to Shelter'}
                    disabled={busy}
                    onPress={() => void handleAdmitReport(report.id)}
                  />
                  <Btn
                    kind="secondary"
                    label={isBn ? 'বাতিল' : 'Decline'}
                    disabled={busy}
                    onPress={() => handleDeclineReport(report.id)}
                  />
                </>
              }
            >
              <IconLine muted icon="clock" text={formatDateTime(report.created_at, locale)} />
              {!!report.description && <Txt size={15}>{report.description}</Txt>}
              <IconLine
                icon="map-pin"
                text={report.area_text || (isBn ? 'এলাকা জানা নেই' : 'Unknown area')}
              />
              <IconLine
                icon="phone"
                text={report.contact_phone || (isBn ? 'ফোন নম্বর নেই' : 'No phone')}
              />
            </RecordCard>
          ))}
        </AppSection>
      )}

      {activeTab === 'cases' && (
        <AppSection title={isBn ? 'শেল্টারের চলমান উদ্ধার কেস' : 'Shelter Rescue Cases'}>
          {cases.length === 0 && (
            <EmptyCard
              title={
                isBn
                  ? 'শেল্টারে বর্তমানে কোনো সক্রিয় উদ্ধার কেস নেই।'
                  : 'No active rescue cases currently in shelter care.'
              }
            />
          )}
          {cases.map((rescueCase) => (
            <RecordCard
              key={rescueCase.id}
              title={`${isBn ? 'কেস' : 'Case'} #${rescueCase.id.slice(0, 8)}`}
              chip={
                <StatusTag
                  status=""
                  tone="confirmed"
                  label={t(`rescue:caseStatus.${camel(rescueCase.status)}`)}
                />
              }
              actions={
                <>
                  <Btn
                    label={isBn ? 'কেস সম্পন্ন করুন' : 'Close Case'}
                    disabled={busy}
                    onPress={() => setClosingCaseId(rescueCase.id)}
                  />
                  <Btn
                    kind="secondary"
                    label={t('rescue:case.open')}
                    onPress={() => router.push(`/rescue/cases/${rescueCase.id}` as never)}
                  />
                </>
              }
            >
              <Txt tone="textSecondary">
                {`${isBn ? 'রিপোর্ট' : 'Report'} #${rescueCase.report_id.slice(0, 8)} · ${
                  isBn ? 'শুরু:' : 'Started:'
                } ${formatDate(rescueCase.created_at, locale)}`}
              </Txt>
            </RecordCard>
          ))}
        </AppSection>
      )}

      {activeTab === 'listings' && (
        <AppSection title={isBn ? 'শেল্টারের দত্তক তালিকা' : 'Shelter Adoption Listings'}>
          <Btn
            label={isBn ? '+ নতুন লিস্টিং' : '+ Add Listing'}
            onPress={() => router.push('/adoption/create' as never)}
          />
          {listings.length === 0 && (
            <EmptyCard
              title={isBn ? 'কোনো সক্রিয় দত্তক লিস্টিং নেই।' : 'No active adoption listings.'}
            />
          )}
          {listings.map((item) => (
            <RecordCard
              key={item.id}
              title={(isBn && item.title_bn) || item.title_en || item.title_bn || '—'}
              chip={
                <StatusTag
                  status=""
                  tone={item.status === 'available' ? 'confirmed' : 'neutral'}
                  label={t(`adoption:listing.status.${item.status}`)}
                />
              }
            >
              <Txt tone="textSecondary">
                {`${text.species(item.species)} · ${text.gender(item.gender)} · ${text.age(item.age_months)}`}
              </Txt>
              <Txt>{(isBn && item.description_bn) || item.description_en}</Txt>
              {(item.is_vaccinated || item.is_neutered) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {item.is_vaccinated && (
                    <StatusTag status="completed" label={isBn ? 'টিকা দেওয়া' : 'Vaccinated'} />
                  )}
                  {item.is_neutered && (
                    <StatusTag status="completed" label={isBn ? 'বন্ধ্যাকরণ করা' : 'Neutered'} />
                  )}
                </View>
              )}
            </RecordCard>
          ))}
        </AppSection>
      )}

      {activeTab === 'applications' && (
        <AppSection title={isBn ? 'গৃহীত দত্তক আবেদনসমূহ' : 'Adoption Applications'}>
          {applications.length === 0 && (
            <EmptyCard
              title={
                isBn
                  ? 'আপনার লিস্টিংয়ের জন্য কোনো অপেক্ষমাণ আবেদন নেই।'
                  : 'No pending applications received.'
              }
            />
          )}
          {applications.map((application) => (
            <RecordCard
              key={application.id}
              title={`${isBn ? 'আবেদনকারী:' : 'Applicant:'} ${application.applicant_id.slice(0, 8)}`}
              chip={
                <StatusTag
                  status=""
                  tone="pending"
                  label={t(`adoption:application.status.${camel(application.status)}`)}
                />
              }
              actions={
                <>
                  <Btn
                    label={isBn ? 'অনুমোদন করুন' : 'Approve'}
                    disabled={busy}
                    onPress={() => void handleDecideApplication(application.id, true)}
                  />
                  <Btn
                    kind="secondary"
                    label={isBn ? 'বাতিল' : 'Reject'}
                    disabled={busy}
                    onPress={() => void handleDecideApplication(application.id, false)}
                  />
                </>
              }
            >
              <Txt size={15}>{`${isBn ? 'কারণ:' : 'Reason:'} ${application.reason}`}</Txt>
              <Txt tone="textSecondary">
                {[
                  t(`adoption:application.homeType.${application.home_type}`),
                  `${isBn ? 'অন্য পোষা প্রাণী:' : 'Other pets:'} ${
                    application.has_other_pets ? (isBn ? 'আছে' : 'Yes') : isBn ? 'নেই' : 'No'
                  }`,
                  application.experience &&
                    `${isBn ? 'অভিজ্ঞতা' : 'Experience'}: ${application.experience}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Txt>
            </RecordCard>
          ))}
        </AppSection>
      )}

      {closingCaseId && (
        <CloseCaseOutcomeModal
          visible
          caseId={closingCaseId}
          isSubmitting={busy}
          onClose={() => setClosingCaseId(null)}
          onSubmit={({ case_id, outcome, note }) =>
            run((client) => closeRescueCase(client, case_id, outcome, note))
          }
        />
      )}
    </Page>
  );
}
