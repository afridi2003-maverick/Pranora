import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from '../theme/primitives';
import { useRouter } from 'expo-router';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  listSellableServices,
  registerProvider,
  storeDocumentPhotos,
  type ServiceOption,
} from '@pranora/api';
import { providerOnboardingSchema, type ProviderType } from '@pranora/validation';
import { PhotoField } from '../../components/PhotoField';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import type { Place } from '../../lib/location';
import { photosToSend } from '../../lib/photos';
import { PlacePicker } from '../map/PlacePicker';

const PROVIDER_TYPES: { id: ProviderType; labelEn: string; labelBn: string }[] = [
  { id: 'vet_clinic', labelEn: 'Veterinary Clinic', labelBn: 'ভেটেরিনারি ক্লিনিক' },
  { id: 'pet_hospital', labelEn: 'Pet Hospital', labelBn: 'পেট হসপিটাল' },
  { id: 'govt_vet_hospital', labelEn: 'Govt Vet Hospital', labelBn: 'সরকারি হাসপাতাল' },
  { id: 'freelance_vet', labelEn: 'Independent Doctor', labelBn: 'স্বাধীন চিকিৎসক' },
  { id: 'groomer', labelEn: 'Pet Grooming', labelBn: 'গ্রুমিং সেলুন' },
  { id: 'boarding', labelEn: 'Pet Boarding', labelBn: 'পেট বোর্ডিং' },
  { id: 'pet_shop', labelEn: 'Pet Shop', labelBn: 'পেট শপ' },
];

const SPECIES_OPTIONS = [
  { id: 'dog', labelEn: 'Dogs', labelBn: 'কুকুর' },
  { id: 'cat', labelEn: 'Cats', labelBn: 'বিড়াল' },
  { id: 'bird', labelEn: 'Birds', labelBn: 'পাখি' },
  { id: 'rabbit', labelEn: 'Rabbits', labelBn: 'খরগোশ' },
  { id: 'cow', labelEn: 'Cattle', labelBn: 'গরু' },
  { id: 'other', labelEn: 'Other', labelBn: 'অন্যান্য' },
] as const;

const DHAKA: Place = { lat: 23.8103, lng: 90.4125 };
const WEEK = [6, 0, 1, 2, 3, 4, 5];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const inputStyle = { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14 };

export function ProviderOnboardingScreen() {
  const router = useRouter();
  const { t, locale, isBangla } = useLocale();
  const { supabase, reloadRoles } = useSession();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Form states
  const [type, setType] = useState<ProviderType>('vet_clinic');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tradeLicenseNo, setTradeLicenseNo] = useState('');
  const [address, setAddress] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const [is24h, setIs24h] = useState(false);
  const [hasEmergency, setHasEmergency] = useState(false);
  const [cancelCutoffHours, setCancelCutoffHours] = useState('2');
  const [speciesTreated, setSpeciesTreated] = useState<string[]>(['dog', 'cat']);

  // Friday closed by default
  const [openDays, setOpenDays] = useState<number[]>([6, 0, 1, 2, 3, 4]);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('20:00');
  const [catalogue] = useLiveData<ServiceOption[]>((client) => listSellableServices(client), {
    empty: [],
    sample: [],
  });
  /** Price typed for each service. Services without a price are not offered. */
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSpecies = (id: string) => {
    if (speciesTreated.includes(id)) {
      if (speciesTreated.length > 1) {
        setSpeciesTreated(speciesTreated.filter((s) => s !== id));
      }
    } else {
      setSpeciesTreated([...speciesTreated, id]);
    }
  };

  const digits = (text: string) => toAsciiDigits(text.trim());
  const pricedServices =
    type === 'pet_shop' ? [] : catalogue.filter((service) => (prices[service.id] ?? '').trim());

  const readForm = () =>
    providerOnboardingSchema.safeParse({
      type,
      name,
      phone: toAsciiDigits(phone),
      email: email.trim() || undefined,
      tradeLicenseNo: tradeLicenseNo.trim() || undefined,
      address,
      latitude: place?.lat,
      longitude: place?.lng,
      is24h,
      hasEmergency,
      offersHomeVisit: false,
      cancelCutoffHours: cancelCutoffHours.trim() ? Number(digits(cancelCutoffHours)) : NaN,
      speciesTreated,
      hours: WEEK.map((weekday) => ({
        weekday,
        openTime: digits(openTime),
        closeTime: digits(closeTime),
        isClosed: !openDays.includes(weekday),
      })),
      services: pricedServices.map((service) => ({
        serviceId: service.id,
        serviceName: isBangla ? service.name_bn : service.name_en,
        price: Number(digits(prices[service.id]!)),
        durationMinutes: 20,
      })),
      documents: [],
    });

  /** Goes on only when everything on this step can be sent. */
  const next = () => {
    const result = readForm();
    const wrong = new Set(result.success ? [] : result.error.issues.map((issue) => issue.path[0]));
    let problem: string | null = null;
    if (step === 1) {
      if (wrong.has('name')) problem = isBangla ? 'প্রতিষ্ঠানের নাম কমপক্ষে ৩ অক্ষরে লিখুন।' : 'Enter a name of at least 3 letters.';
      else if (wrong.has('phone')) problem = isBangla ? 'সঠিক মোবাইল নম্বর লিখুন।' : 'Enter a valid mobile number.';
      else if (wrong.has('email')) problem = isBangla ? 'সঠিক ইমেইল লিখুন।' : 'Enter a valid email address.';
    } else if (step === 2) {
      if (wrong.has('address')) problem = isBangla ? 'পূর্ণ ঠিকানা লিখুন।' : 'Enter the full address.';
      else if (!place) problem = isBangla ? 'ম্যাপে জায়গাটি দেখান।' : 'Show the place on the map.';
    } else {
      const [from, to] = [digits(openTime), digits(closeTime)];
      if (wrong.has('cancelCutoffHours')) problem = isBangla ? 'বাতিলের সময় ০ থেকে ৪৮ ঘণ্টার মধ্যে দিন।' : 'The cut-off must be 0 to 48 hours.';
      else if (openDays.length > 0 && !(TIME.test(from) && TIME.test(to) && from < to)) problem = isBangla ? 'সময় ০৯:০০ এর মতো করে লিখুন। খোলার সময় বন্ধের আগে হবে।' : 'Write times like 09:00. Opening must be before closing.';
      else if (wrong.has('services')) problem = isBangla ? 'সেবার দাম সংখ্যায় লিখুন।' : 'Service prices must be numbers.';
    }
    setError(problem);
    if (!problem) setStep((s) => (s + 1) as typeof step);
  };

  const handleSubmit = async () => {
    const result = readForm();
    if (!supabase || !place || !result.success) {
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
      await registerProvider(supabase, { ...result.data, documents });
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
          {isBangla ? 'প্রতিষ্ঠান সফলভাবে নিবন্ধিত হয়েছে!' : 'Clinic Registered Successfully!'}
        </Text>
        <Text style={{ fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20, marginBottom: 24 }}>
          {isBangla
            ? 'আপনার আবেদনটি গৃহীত হয়েছে। আমাদের টিম ২৪-৪৮ ঘণ্টার মধ্যে তথ্য যাচাই করবে।'
            : 'Your registration has been submitted for verification. Admin review takes 24-48 hours.'}
        </Text>
        <TouchableOpacity
          onPress={() => router.replace(type === 'pet_shop' ? '/services' : '/provider/dashboard')}
          style={{ backgroundColor: '#10b981', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 }}
        >
          <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 16 }}>
            {t(type === 'pet_shop' ? 'common:actions.done' : 'dash-core:openDashboard')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#f9fafb' }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Header */}
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#111827' }}>
          {isBangla ? 'ক্লিনিক ও সেবা নিবন্ধন' : 'Register Your Clinic'}
        </Text>
        <Text style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
          {isBangla ? `ধাপ ${step} এর ৪` : `Step ${step} of 4`}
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
            {isBangla ? 'প্রতিষ্ঠানের সাধারণ তথ্য' : 'General Info'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 }}>
            {isBangla ? 'প্রতিষ্ঠানের ধরণ' : 'Provider Type'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {PROVIDER_TYPES.map((pt) => {
              const selected = type === pt.id;
              return (
                <TouchableOpacity
                  key={pt.id}
                  onPress={() => setType(pt.id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: selected ? '#10b981' : '#d1d5db',
                    backgroundColor: selected ? '#ecfdf5' : '#ffffff',
                  }}
                >
                  <Text style={{ fontSize: 12, color: selected ? '#059669' : '#374151', fontWeight: selected ? 'bold' : 'normal' }}>
                    {isBangla ? pt.labelBn : pt.labelEn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'ক্লিনিকের নাম *' : 'Clinic / Practice Name *'}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Care Pet Clinic & Surgery"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'অফিসিয়াল ফোন নম্বর *' : 'Contact Phone *'}
          </Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'ইমেইল' : 'Email Address'}
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            placeholder="clinic@pranora.com"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 12 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'ট্রেড লাইসেন্স নম্বর' : 'Trade License Number'}
          </Text>
          <TextInput
            value={tradeLicenseNo}
            onChangeText={setTradeLicenseNo}
            placeholder="TRAD/2026/0123"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14 }}
          />
        </View>
      )}

      {/* Step 2: Location */}
      {step === 2 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBangla ? 'ঠিকানা ও অবস্থান' : 'Address & GPS Coordinates'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'পূর্ণ ঠিকানা *' : 'Street Address *'}
          </Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            multiline
            numberOfLines={3}
            placeholder="House, Road, Area, Dhaka"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, minHeight: 70, marginBottom: 12 }}
          />

          <View style={{ marginBottom: 16 }}>
            <PlacePicker
              label={isBangla ? 'ম্যাপে অবস্থান *' : 'Place on the map *'}
              value={place}
              center={DHAKA}
              onChange={setPlace}
            />
          </View>

          <TouchableOpacity
            onPress={() => setIs24h(!is24h)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}
          >
            <View style={{ width: 20, height: 20, borderWidth: 1, borderColor: '#d1d5db', borderRadius: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: is24h ? '#10b981' : '#ffffff' }}>
              {is24h && <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
            </View>
            <Text style={{ fontSize: 13, color: '#374151' }}>
              {isBangla ? '২৪ ঘণ্টা খোলা থাকে (24/7 Service)' : '24/7 Open'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setHasEmergency(!hasEmergency)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}
          >
            <View style={{ width: 20, height: 20, borderWidth: 1, borderColor: '#d1d5db', borderRadius: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: hasEmergency ? '#10b981' : '#ffffff' }}>
              {hasEmergency && <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
            </View>
            <Text style={{ fontSize: 13, color: '#374151' }}>
              {isBangla ? 'জরুরি সেবা (Emergency Care) চালু রয়েছে' : 'Emergency Critical Care Available'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Step 3: Species & Cut-off */}
      {step === 3 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBangla ? 'প্রাণী ও নীতিমালার শর্ত' : 'Species & Booking Policies'}
          </Text>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
            {isBangla ? 'অ্যাপয়েন্টমেন্ট বাতিলের কাট-অফ সময় (ঘণ্টা)' : 'Cancellation Cut-off Window (Hours)'}
          </Text>
          <TextInput
            value={cancelCutoffHours}
            onChangeText={setCancelCutoffHours}
            keyboardType="numeric"
            style={{ borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 16 }}
          />

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 }}>
            {isBangla ? 'যেসব প্রাণীর চিকিৎসা দেওয়া হয়' : 'Species Treated'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SPECIES_OPTIONS.map((spec) => {
              const selected = speciesTreated.includes(spec.id);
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
                    {selected ? '✓ ' : ''}{isBangla ? spec.labelBn : spec.labelEn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginTop: 16, marginBottom: 8 }}>
            {isBangla ? 'যেসব দিন খোলা' : 'Open days'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {WEEK.map((day) => {
              const selected = openDays.includes(day);
              return (
                <TouchableOpacity
                  key={day}
                  onPress={() => setOpenDays(selected ? openDays.filter((d) => d !== day) : [...openDays, day])}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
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
                    {selected ? '✓ ' : ''}{t(`dash-work:doctor.schedule.days.${day}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            {([
              ['start', openTime, setOpenTime],
              ['end', closeTime, setCloseTime],
            ] as const).map(([key, value, setValue]) => (
              <View key={key} style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 4 }}>
                  {t(`dash-work:doctor.schedule.${key}`)}
                </Text>
                <TextInput value={value} onChangeText={setValue} maxLength={5} style={inputStyle} />
              </View>
            ))}
          </View>

          {type !== 'pet_shop' && catalogue.length > 0 && (
            <>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginTop: 16 }}>
                {isBangla ? 'সেবা ও দাম (টাকা)' : 'Services and prices (BDT)'}
              </Text>
              <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
                {isBangla
                  ? 'যেসব সেবা দেন শুধু সেগুলোর দাম লিখুন। সেবা না থাকলে কেউ বুক করতে পারবেন না।'
                  : 'Fill in a price only for what you offer. Without a service nobody can book.'}
              </Text>
              {catalogue.map((service) => {
                const label = isBangla ? service.name_bn : service.name_en;
                return (
                  <View key={service.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <Text style={{ flex: 1, fontSize: 14, color: '#374151' }}>{label}</Text>
                    <TextInput
                      value={prices[service.id] ?? ''}
                      onChangeText={(value) => setPrices((prev) => ({ ...prev, [service.id]: value }))}
                      accessibilityLabel={label}
                      keyboardType="numeric"
                      style={{ ...inputStyle, width: 100 }}
                    />
                  </View>
                );
              })}
            </>
          )}
        </View>
      )}

      {/* Step 4: Review */}
      {step === 4 && (
        <View style={{ backgroundColor: '#ffffff', padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb' }}>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 12 }}>
            {isBangla ? 'তথ্য পর্যালোচনা ও জমা' : 'Summary & Submit'}
          </Text>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'নাম:' : 'Name:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{name}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'ফোন:' : 'Phone:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{phone}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'ঠিকানা:' : 'Address:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{address}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'কাট-অফ:' : 'Cut-off:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{cancelCutoffHours}h</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'প্রাণী:' : 'Species:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{SPECIES_OPTIONS.filter((x) => speciesTreated.includes(x.id)).map((x) => (isBangla ? x.labelBn : x.labelEn)).join(', ')}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#6b7280', fontSize: 13 }}>{isBangla ? 'সেবা:' : 'Services:'}</Text>
              <Text style={{ fontWeight: '600', color: '#111827', fontSize: 13 }}>{formatNumber(pricedServices.length, locale)}</Text>
            </View>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '600', color: '#374151', marginTop: 16, marginBottom: 8 }}>
            {t('provider:documents.label')}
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
              {isBangla ? 'পূর্ববর্তী' : 'Back'}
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
              {isBangla ? 'পরবর্তী' : 'Next'}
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
                {isBangla ? 'জমা দিন' : 'Submit'}
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}
