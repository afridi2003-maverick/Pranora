import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from '../theme/primitives';
import { useRouter } from 'expo-router';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  DISTRICTS,
  canRegisterShelter,
  getMyShelterProfile,
  registerShelter,
  storeDocumentPhotos,
  type ShelterProviderRow,
} from '@pranora/api';
import { shelterOnboardingSchema } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { PhotoField } from '../../components/PhotoField';
import { AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { photosToSend } from '../../lib/photos';
import { DistrictPicker } from '../adoption/common';

const SPECIES_LIST = [
  { id: 'dog', labelEn: 'Dogs', labelBn: 'কুকুর' },
  { id: 'cat', labelEn: 'Cats', labelBn: 'বিড়াল' },
  { id: 'bird', labelEn: 'Birds', labelBn: 'পাখি' },
  { id: 'rabbit', labelEn: 'Rabbits', labelBn: 'খরগোশ' },
  { id: 'cow', labelEn: 'Cattle', labelBn: 'গরু' },
  { id: 'goat', labelEn: 'Goats', labelBn: 'ছাগল' },
  { id: 'poultry', labelEn: 'Poultry', labelBn: 'হাঁস-মুরগি' },
  { id: 'other', labelEn: 'Wildlife/Other', labelBn: 'অন্যান্য' },
] as const;

export function ShelterOnboardingScreen() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { supabase, reloadRoles } = useSession();
  const isBn = locale === 'bn';

  const [own, ownState] = useLiveData<ShelterProviderRow | null>(getMyShelterProfile, {
    empty: null,
    sample: null,
  });
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [capacity, setCapacity] = useState('50');
  const [supportedSpecies, setSupportedSpecies] = useState<string[]>(['dog', 'cat']);
  const [emergencyIntake, setEmergencyIntake] = useState(true);

  const [photos, setPhotos] = useState<string[]>([]);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSpecies = (id: string) => {
    if (supportedSpecies.includes(id)) {
      if (supportedSpecies.length > 1) {
        setSupportedSpecies(supportedSpecies.filter((s) => s !== id));
      }
    } else {
      setSupportedSpecies([...supportedSpecies, id]);
    }
  };

  /** Checks the fields of a step, or all of them, and says what is missing. */
  const readForm = () =>
    shelterOnboardingSchema.safeParse({
      name,
      nameBn: nameBn.trim() || undefined,
      phone: toAsciiDigits(phone),
      email: email.trim() || undefined,
      address,
      divisionId: DISTRICTS.find((d) => d.id === districtId)?.divisionId,
      districtId: districtId ?? undefined,
      capacity: Number(toAsciiDigits(capacity.trim())),
      supportedSpecies,
      emergencyIntake,
      documents: [],
    });

  const next = () => {
    const result = readForm();
    const wrong = new Set(result.success ? [] : result.error.issues.map((issue) => issue.path[0]));
    let problem: string | null = null;
    if (step === 1) {
      if (wrong.has('name')) problem = isBn ? 'শেল্টারের নাম কমপক্ষে ৩ অক্ষরে লিখুন।' : 'Enter a shelter name of at least 3 letters.';
      else if (wrong.has('phone')) problem = isBn ? 'সঠিক মোবাইল নম্বর লিখুন।' : 'Enter a valid mobile number.';
      else if (wrong.has('email')) problem = isBn ? 'সঠিক ইমেইল লিখুন।' : 'Enter a valid email address.';
    } else if (step === 2) {
      if (wrong.has('address')) problem = isBn ? 'পূর্ণ ঠিকানা লিখুন।' : 'Enter the full address.';
      else if (!districtId) problem = isBn ? 'জেলা বেছে নিন।' : 'Choose a district.';
    } else if (wrong.has('capacity')) {
      problem = isBn ? 'ধারণক্ষমতা একটি পূর্ণ সংখ্যা হতে হবে।' : 'Capacity must be a whole number above zero.';
    }
    setError(problem);
    if (!problem) setStep((s) => (s + 1) as typeof step);
  };

  const handleSubmit = async () => {
    const result = readForm();
    if (!supabase || !result.success) {
      setError(t('common:load.actionFailed'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let documents: string[];
      try {
        documents = await storeDocumentPhotos(supabase, photosToSend(photos));
      } catch {
        setError(t('provider:documents.uploadFailed'));
        return;
      }
      await registerShelter(supabase, { ...result.data, documents });
      setSubmitted(true);
      void reloadRoles();
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <View style={{ flex: 1, backgroundColor: '#f9fafb', padding: 24, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#dcfce7', justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
          <Text style={{ fontSize: 28, color: '#16a34a', fontWeight: 'bold' }}>✓</Text>
        </View>
        <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#111827', textAlign: 'center', marginBottom: 8 }}>
          {isBn ? 'শেল্টার নিবন্ধন সম্পন্ন হয়েছে!' : 'Shelter Registered Successfully!'}
        </Text>
        <Text style={{ fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
          {isBn
            ? 'আপনার আবেদনটি পর্যালোচনার জন্য জমা দেওয়া হয়েছে। ২৪-৪৮ ঘণ্টার মধ্যে ভেরিফিকেশন সম্পন্ন হবে।'
            : 'Your registration has been submitted for verification. Admin review takes 24-48 hours.'}
        </Text>
        <TouchableOpacity
          onPress={() => router.replace('/shelter/dashboard' as never)}
          style={{ backgroundColor: '#10b981', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 }}
        >
          <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 16 }}>
            {isBn ? 'ড্যাশবোর্ডে প্রবেশ করুন' : 'Go to Shelter Dashboard'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (ownState.status !== 'ready' || !canRegisterShelter(own)) {
    return (
      <LoadGate state={ownState}>
        <AppStateView
          title={t('rescue:shelter.already')}
          actionTitle={t('rescue:shelter.dashboard')}
          onAction={() => router.replace('/shelter/dashboard' as never)}
        />
      </LoadGate>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#f9fafb' }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Header */}
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#111827' }}>
          {isBn ? 'শেল্টার নিবন্ধন' : 'Register Your Shelter'}
        </Text>
        <Text style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
          {isBn ? `ধাপ ${formatNumber(step, locale)} এর ৪` : `Step ${step} of 4`}
        </Text>
      </View>

      {/* Step Indicators */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }}>
        {[1, 2, 3, 4].map((s) => (
          <View
            key={s}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: s <= step ? '#10b981' : '#e5e7eb',
            }}
          />
        ))}
      </View>

      {/* Step 1: Info */}
      {step === 1 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBn ? 'প্রাথমিক তথ্য' : 'General Info'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'শেল্টারের নাম (ইংরেজি) *' : 'Shelter Name (English) *'}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Dhaka Animal Rescue"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'শেল্টারের নাম (বাংলা)' : 'Shelter Name (Bangla)'}
          </Text>
          <TextInput
            value={nameBn}
            onChangeText={setNameBn}
            placeholder="যেমন: ঢাকা প্রাণী উদ্ধার কেন্দ্র"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'ফোন নম্বর *' : 'Contact Phone *'}
          </Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'ইমেইল' : 'Email Address'}
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            placeholder="contact@shelter.org"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14 }}
          />
        </View>
      )}

      {/* Step 2: Location */}
      {step === 2 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBn ? 'ঠিকানা ও অবস্থান' : 'Location'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'পূর্ণ ঠিকানা *' : 'Address *'}
          </Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            multiline
            numberOfLines={3}
            placeholder="House, Road, Area, District"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, minHeight: 70, marginBottom: 12 }}
          />
          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'জেলা *' : 'District *'}
          </Text>
          <DistrictPicker value={districtId} onChange={setDistrictId} />
        </View>
      )}

      {/* Step 3: Capacity & Species */}
      {step === 3 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBn ? 'ধারণক্ষমতা ও সেবা' : 'Capacity & Services'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBn ? 'প্রাণী ধারণক্ষমতা' : 'Total Capacity'}
          </Text>
          <TextInput
            value={capacity}
            onChangeText={setCapacity}
            keyboardType="numeric"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 16 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 }}>
            {isBn ? 'যেসব প্রাণীর সেবা দেওয়া হয়' : 'Supported Species'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {SPECIES_LIST.map((spec) => {
              const selected = supportedSpecies.includes(spec.id);
              return (
                <TouchableOpacity
                  key={spec.id}
                  onPress={() => toggleSpecies(spec.id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: selected ? '#10b981' : '#d1d5db',
                    backgroundColor: selected ? '#ecfdf5' : '#ffffff',
                  }}
                >
                  <Text style={{ fontSize: 13, color: selected ? '#059669' : '#374151', fontWeight: selected ? 'bold' : 'normal' }}>
                    {selected ? '✓ ' : ''}{isBn ? spec.labelBn : spec.labelEn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            onPress={() => setEmergencyIntake(!emergencyIntake)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}
          >
            <View style={{ width: 20, height: 20, borderWidth: 1, borderColor: '#d1d5db', borderRadius: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: emergencyIntake ? '#10b981' : '#ffffff' }}>
              {emergencyIntake && <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
            </View>
            <Text style={{ fontSize: 13, color: '#374151' }}>
              {isBn ? '২৪/৭ জরুরি উদ্ধার সেবা চালু রয়েছে' : 'Available for 24/7 Emergency Intakes'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Step 4: Review */}
      {step === 4 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBn ? 'তথ্য পর্যালোচনা' : 'Review Summary'}
          </Text>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBn ? 'নাম:' : 'Name:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{name}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBn ? 'ফোন:' : 'Phone:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{phone}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBn ? 'ঠিকানা:' : 'Address:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{address}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBn ? 'ধারণক্ষমতা:' : 'Capacity:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{capacity}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBn ? 'প্রাণী:' : 'Species:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{SPECIES_LIST.filter((x) => supportedSpecies.includes(x.id)).map((x) => (isBn ? x.labelBn : x.labelEn)).join(', ')}</Text>
            </View>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginTop: 16, marginBottom: 8 }}>
            {t('provider:documents.shelterLabel')}
          </Text>
          <PhotoField
            photos={photos}
            setPhotos={setPhotos}
            onBusy={setPhotosBusy}
            disabled={submitting}
            max={5}
            hint={t('provider:documents.photoHelp')}
          />
        </View>
      )}

      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#dc2626', fontSize: 14, marginTop: 16 }}>
          {error}
        </Text>
      )}

      {/* Navigation Buttons */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 }}>
        {step > 1 ? (
          <TouchableOpacity
            onPress={() => {
              setError(null);
              setStep((s) => (s - 1) as typeof step);
            }}
            style={{ paddingVertical: 12, paddingHorizontal: 20, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db' }}
          >
            <Text style={{ color: '#374151', fontWeight: '600' }}>
              {isBn ? 'পূর্ববর্তী' : 'Back'}
            </Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}

        {step < 4 ? (
          <TouchableOpacity
            onPress={next}
            style={{ backgroundColor: '#10b981', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 }}
          >
            <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>
              {isBn ? 'পরবর্তী' : 'Next'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={submitting || photosBusy}
            style={{ backgroundColor: '#10b981', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8, opacity: submitting ? 0.7 : 1 }}
          >
            {submitting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>
                {isBn ? 'জমা দিন' : 'Submit'}
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}
