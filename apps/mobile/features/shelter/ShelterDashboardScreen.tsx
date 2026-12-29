import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { View, Text, ScrollView, TouchableOpacity } from '../theme/primitives';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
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
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useListingText } from '../adoption/common';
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

const camel = (status: string) => status.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function ShelterDashboardScreen() {
  const { t, locale } = useLocale();
  const text = useListingText();
  const router = useRouter();
  const isBn = locale === 'bn';
  const [activeTab, setActiveTab] = useState<'queue' | 'cases' | 'listings' | 'applications'>('queue');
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
  const confirmThen = (title: string, action: string, change: (client: TypedSupabaseClient) => Promise<unknown>) =>
    Alert.alert(title, undefined, [
      { text: t('dash-work:common.cancel'), style: 'cancel' },
      { text: action, style: 'destructive', onPress: () => void runOrAlert(change) },
    ]);

  const handleAdmitReport = (id: string) => runOrAlert((c) => reviewAnimalReport(c, id, true, shelter.id));
  const handleDeclineReport = (id: string) =>
    confirmThen(isBn ? 'রিপোর্টটি বাতিল করবেন?' : 'Decline this report?', isBn ? 'বাতিল' : 'Decline', (c) =>
      reviewAnimalReport(c, id, false)
    );
  const handleDecideApplication = (id: string, approve: boolean) =>
    approve
      ? runOrAlert((c) => decideAdoptionApplication(c, id, true))
      : confirmThen(isBn ? 'আবেদনটি বাতিল করবেন?' : 'Reject this application?', isBn ? 'বাতিল' : 'Reject', (c) =>
          decideAdoptionApplication(c, id, false)
        );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#f9fafb' }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Shelter Header */}
      <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#111827' }}>
              {isBn && shelter.name_bn ? shelter.name_bn : shelter.name_en}
            </Text>
            <Text style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
              {[shelter.phone, shelter.email].filter(Boolean).join(' • ')}
            </Text>
          </View>
          <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
            <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#16a34a' }}>
              {t(`rescue:shelter.status.${shelter.verification}`)}
            </Text>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6' }}>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: '#6b7280' }}>{isBn ? 'ধারণক্ষমতা' : 'Capacity'}</Text>
            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginTop: 2 }}>
              {capacity == null ? '—' : formatNumber(capacity, locale)}
            </Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: '#6b7280' }}>{isBn ? 'রিপোর্ট' : 'Queue'}</Text>
            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#ef4444', marginTop: 2 }}>{formatNumber(queue.length, locale)}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: '#6b7280' }}>{isBn ? 'কেস' : 'Cases'}</Text>
            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginTop: 2 }}>{formatNumber(cases.length, locale)}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: '#6b7280' }}>{isBn ? 'লিস্টিং' : 'Listings'}</Text>
            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginTop: 2 }}>{formatNumber(listings.length, locale)}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: '#6b7280' }}>{isBn ? 'আবেদন' : 'Apps'}</Text>
            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#3b82f6', marginTop: 2 }}>{formatNumber(applications.length, locale)}</Text>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View style={{ flexDirection: 'row', backgroundColor: '#ffffff', borderRadius: 8, padding: 4, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 16 }}>
        {(['queue', 'cases', 'listings', 'applications'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: 6,
              alignItems: 'center',
              backgroundColor: activeTab === tab ? '#10b981' : 'transparent',
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: activeTab === tab ? 'bold' : '500',
                color: activeTab === tab ? '#ffffff' : '#4b5563',
              }}
            >
              {tab === 'queue' ? (isBn ? 'রিপোর্ট' : 'Queue') :
               tab === 'cases' ? (isBn ? 'কেস' : 'Cases') :
               tab === 'listings' ? (isBn ? 'লিস্টিং' : 'Listings') :
               (isBn ? 'আবেদন' : 'Apps')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tab 1: Queue */}
      {activeTab === 'queue' && (
        <View style={{ gap: 12 }}>
          {queue.length === 0 ? (
            <View style={{ backgroundColor: '#ffffff', padding: 24, borderRadius: 12, alignItems: 'center' }}>
              <Text style={{ color: '#6b7280', fontSize: 14 }}>
                {isBn ? 'বর্তমানে কোনো অপেক্ষমাণ রিপোর্ট নেই।' : 'No pending reports in queue.'}
              </Text>
            </View>
          ) : (
            queue.map((rep) => (
              <View key={rep.id} style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={{ fontWeight: 'bold', color: '#111827', textTransform: 'capitalize' }}>
                    {t(`pets:species.${rep.species}`)} • {t(`rescue:report.types.${rep.kind}`)}
                  </Text>
                  <View style={{ backgroundColor: '#fee2e2', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                    <Text style={{ fontSize: 10, color: '#dc2626', fontWeight: 'bold' }}>
                      {t(`dash-work:rescuer.urgency.${rep.urgency}`)}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 13, color: '#374151', marginBottom: 8 }}>{rep.description}</Text>
                <Text style={{ fontSize: 11, color: '#6b7280', marginBottom: 12 }}>
                  📍 {rep.area_text} • 📞 {rep.contact_phone}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => handleDeclineReport(rep.id)}
                    style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#d1d5db' }}
                  >
                    <Text style={{ fontSize: 12, color: '#374151' }}>{isBn ? 'বাতিল' : 'Decline'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => void handleAdmitReport(rep.id)}
                    style={{ backgroundColor: '#10b981', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6 }}
                  >
                    <Text style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }}>
                      {isBn ? 'শেল্টারে গ্রহণ' : 'Admit'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Tab 2: Cases */}
      {activeTab === 'cases' && (
        <View style={{ gap: 12 }}>
          {cases.length === 0 ? (
            <View style={{ backgroundColor: '#ffffff', padding: 24, borderRadius: 12, alignItems: 'center' }}>
              <Text style={{ color: '#6b7280', fontSize: 14 }}>
                {isBn ? 'কোনো সক্রিয় উদ্ধার কেস নেই।' : 'No active rescue cases.'}
              </Text>
            </View>
          ) : (
            cases.map((c) => (
              <View key={c.id} style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontWeight: 'bold', color: '#111827' }}>{locale === 'bn' ? 'কেস' : 'Case'} #{c.id.slice(0, 8)}</Text>
                  <Text style={{ fontSize: 11, color: '#10b981', fontWeight: '600' }}>{t(`rescue:caseStatus.${camel(c.status)}`)}</Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
                  {locale === 'bn' ? 'শুরু:' : 'Started:'} {formatDate(c.created_at, locale)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                  <TouchableOpacity
                    onPress={() => router.push(`/rescue/cases/${c.id}` as never)}
                    style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#d1d5db' }}
                  >
                    <Text style={{ fontSize: 12, color: '#374151' }}>{t('rescue:case.open')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => setClosingCaseId(c.id)}
                    style={{ backgroundColor: '#10b981', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6 }}
                  >
                    <Text style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }}>
                      {isBn ? 'কেস সম্পন্ন করুন' : 'Close Case'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Tab 3: Listings */}
      {activeTab === 'listings' && (
        <View style={{ gap: 12 }}>
          <TouchableOpacity
            onPress={() => router.push('/adoption/create' as never)}
            style={{ alignSelf: 'flex-end', backgroundColor: '#10b981', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 6 }}
          >
            <Text style={{ fontSize: 13, color: '#ffffff', fontWeight: 'bold' }}>
              {isBn ? '+ নতুন লিস্টিং' : '+ Add Listing'}
            </Text>
          </TouchableOpacity>
          {listings.length === 0 ? (
            <View style={{ backgroundColor: '#ffffff', padding: 24, borderRadius: 12, alignItems: 'center' }}>
              <Text style={{ color: '#6b7280', fontSize: 14 }}>
                {isBn ? 'কোনো সক্রিয় দত্তক লিস্টিং নেই।' : 'No active listings.'}
              </Text>
            </View>
          ) : (
            listings.map((item) => (
              <View key={item.id} style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontWeight: 'bold', color: '#111827' }}>
                    {isBn && item.title_bn ? item.title_bn : item.title_en}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#10b981', fontWeight: '600' }}>{t(`adoption:listing.status.${item.status}`)}</Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}>
                  {text.species(item.species)} • {text.gender(item.gender)} • {text.age(item.age_months)}
                </Text>
                <Text style={{ fontSize: 12, color: '#374151' }}>
                  {isBn && item.description_bn ? item.description_bn : item.description_en}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {/* Tab 4: Applications */}
      {activeTab === 'applications' && (
        <View style={{ gap: 12 }}>
          {applications.length === 0 ? (
            <View style={{ backgroundColor: '#ffffff', padding: 24, borderRadius: 12, alignItems: 'center' }}>
              <Text style={{ color: '#6b7280', fontSize: 14 }}>
                {isBn ? 'কোনো অপেক্ষমাণ আবেদন নেই।' : 'No applications received.'}
              </Text>
            </View>
          ) : (
            applications.map((app) => (
              <View key={app.id} style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontWeight: 'bold', color: '#111827' }}>{isBn ? 'আবেদন' : 'Application'} #{app.id.slice(0, 8)}</Text>
                  <Text style={{ fontSize: 11, color: '#f59e0b', fontWeight: 'bold' }}>{t(`adoption:application.status.${camel(app.status)}`)}</Text>
                </View>
                <Text style={{ fontSize: 13, color: '#374151', marginVertical: 6 }}>{app.reason}</Text>
                <Text style={{ fontSize: 11, color: '#6b7280', marginBottom: 12 }}>
                  {t(`adoption:application.homeType.${app.home_type}`)} • {isBn ? 'অন্য পোষা প্রাণী:' : 'Other pets:'} {app.has_other_pets ? (isBn ? 'আছে' : 'Yes') : (isBn ? 'নেই' : 'No')}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => void handleDecideApplication(app.id, false)}
                    style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: '#d1d5db' }}
                  >
                    <Text style={{ fontSize: 12, color: '#374151' }}>{isBn ? 'বাতিল' : 'Reject'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => void handleDecideApplication(app.id, true)}
                    style={{ backgroundColor: '#10b981', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6 }}
                  >
                    <Text style={{ fontSize: 12, color: '#ffffff', fontWeight: 'bold' }}>
                      {isBn ? 'অনুমোদন' : 'Approve'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {closingCaseId && (
        <CloseCaseOutcomeModal
          visible
          caseId={closingCaseId}
          isSubmitting={busy}
          onClose={() => setClosingCaseId(null)}
          onSubmit={({ case_id, outcome, note }) => run((client) => closeRescueCase(client, case_id, outcome, note))}
        />
      )}
    </ScrollView>
  );
}
