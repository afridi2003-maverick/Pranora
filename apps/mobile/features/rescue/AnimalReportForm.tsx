import React, { useState } from 'react';
import { Image } from 'react-native';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import {
  CreateAnimalReportSchema,
  type CreateAnimalReportInput,
  type AnimalReportKind,
  type UrgencyLevel,
} from '@pranora/validation';
import {
  DISTRICTS,
  getDistrictsByDivision,
  getDivisions,
  type CreateReportPayload,
  type PetRow,
} from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import type { Place } from '../../lib/location';
import { PlacePicker } from '../map/PlacePicker';

interface AnimalReportFormProps {
  userPets?: PetRow[];
  onSubmit: (payload: CreateReportPayload) => Promise<{ error?: string; reportId?: string }>;
  onCancel?: () => void;
  isSubmitting?: boolean;
}

const KINDS: { id: AnimalReportKind; bn: string; en: string; icon: string }[] = [
  { id: 'injured', bn: 'আহত প্রাণী', en: 'Injured Animal', icon: '🚑' },
  { id: 'lost', bn: 'হারিয়ে যাওয়া পোষ্য', en: 'Lost Pet', icon: '🔍' },
  { id: 'found', bn: 'খুঁজে পাওয়া প্রাণী', en: 'Found Animal', icon: '🐾' },
  { id: 'abandoned', bn: 'পরিত্যক্ত প্রাণী', en: 'Abandoned Animal', icon: '📦' },
];

const URGENCIES: { id: UrgencyLevel; bn: string; en: string; color: string }[] = [
  { id: 'critical', bn: 'জরুরি (মারাত্মক আহত)', en: 'Critical (Severe)', color: 'bg-red-600' },
  { id: 'high', bn: 'উচ্চ (অবিলম্বে প্রয়োজন)', en: 'High (Immediate)', color: 'bg-amber-600' },
  { id: 'medium', bn: 'মাঝারি', en: 'Medium', color: 'bg-green-700' },
  { id: 'low', bn: 'কম', en: 'Low', color: 'bg-green-200' },
];

const SPECIES_LIST: { id: SpeciesType; bn: string; en: string }[] = [
  { id: 'dog', bn: 'কুকুর', en: 'Dog' },
  { id: 'cat', bn: 'বিড়াল', en: 'Cat' },
  { id: 'bird', bn: 'পাখি', en: 'Bird' },
  { id: 'rabbit', bn: 'খরগোশ', en: 'Rabbit' },
  { id: 'cow', bn: 'গরু', en: 'Cow' },
  { id: 'goat', bn: 'ছাগল', en: 'Goat' },
  { id: 'poultry', bn: 'হাঁস-মুরগি', en: 'Poultry' },
  { id: 'other', bn: 'অন্যান্য', en: 'Other' },
];

const DHAKA = DISTRICTS.find((d) => d.nameEn === 'Dhaka')!;

/** A first guess from the pin; the person can still change it. */
const nearestDistrict = ({ lat, lng }: Place) =>
  DISTRICTS.reduce((best, d) =>
    Math.hypot(d.lat - lat, d.lng - lng) < Math.hypot(best.lat - lat, best.lng - lng) ? d : best
  );

/** Reads "2026-12-25 18:30", also in Bangla digits, as Dhaka time. Undefined when it is not a past time. */
function readLastSeen(text: string): string | undefined {
  const digits = text.trim().replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const [, day, hour = '12', minute = '00'] = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(digits) ?? [];
  const time = new Date(`${day}T${hour.padStart(2, '0')}:${minute}:00+06:00`).getTime();
  // Without an hour, noon today may still be ahead
  const latest = Date.now() + (digits.length > 10 ? 0 : 86_400_000 / 2);
  return time <= latest ? new Date(Math.min(time, Date.now())).toISOString() : undefined;
}

export function AnimalReportForm({
  userPets = [],
  onSubmit,
  onCancel,
  isSubmitting = false,
}: AnimalReportFormProps) {
  const { t, isBangla } = useLocale();

  const [kind, setKind] = useState<AnimalReportKind>('injured');
  const [urgency, setUrgency] = useState<UrgencyLevel>('medium');
  const [species, setSpecies] = useState<SpeciesType>('dog');
  const [petId, setPetId] = useState<string>('');
  const [lastSeenAt, setLastSeenAt] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [areaText, setAreaText] = useState<string>('');
  const [districtId, setDistrictId] = useState<number>(DHAKA.id);
  const district = DISTRICTS.find((d) => d.id === districtId) ?? DHAKA;
  // Empty until the person sets it: a made-up place would send rescuers the wrong way
  const [place, setPlace] = useState<Place | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [errors, setErrors] = useState<Partial<Record<keyof CreateAnimalReportInput | 'root', string>>>({});

  // When user selects their own registered pet for lost animal report
  const handleSelectOwnPet = (selectedPetId: string) => {
    setPetId(selectedPetId);
    const chosenPet = userPets.find((p) => p.id === selectedPetId);
    if (chosenPet) {
      setSpecies(chosenPet.species);
      if (chosenPet.photo_url && !photos.includes(chosenPet.photo_url)) {
        setPhotos((prev) => [chosenPet.photo_url!, ...prev]);
      }
    }
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePlace = (next: Place) => {
    setPlace(next);
    setDistrictId(nearestDistrict(next).id);
  };

  const isLostOrFound = kind === 'lost' || kind === 'found';

  const handleSubmit = async () => {
    setErrors({});
    const seenAt = isLostOrFound && lastSeenAt.trim() ? readLastSeen(lastSeenAt) : null;
    if (!place || seenAt === undefined) {
      setErrors({
        latitude: place ? undefined : t('map:pin.required'),
        last_seen_at: seenAt === undefined ? t('rescue:report.lastSeenInvalid') : undefined,
        root: t('rescue:report.checkFields'),
      });
      return;
    }

    const payloadToValidate: CreateAnimalReportInput = {
      kind,
      urgency,
      species,
      pet_id: kind === 'lost' && petId ? petId : null,
      last_seen_at: seenAt,
      contact_phone: contactPhone.trim() || null,
      description: description.trim() || null,
      photos,
      latitude: place.lat,
      longitude: place.lng,
      area_text: areaText.trim() || null,
      district_id: districtId,
      upazila_id: null,
    };

    const parseResult = CreateAnimalReportSchema.safeParse(payloadToValidate);
    if (!parseResult.success) {
      const fieldErrors: Partial<Record<keyof CreateAnimalReportInput | 'root', string>> = {};
      parseResult.error.errors.forEach((err) => {
        const fieldName = err.path[0] as keyof CreateAnimalReportInput;
        fieldErrors[fieldName] = t(err.message);
      });
      fieldErrors.root = t('rescue:report.checkFields');
      setErrors(fieldErrors);
      return;
    }

    const res = await onSubmit({
      ...parseResult.data,
      photos: parseResult.data.photos ?? [],
    });

    if (res.error) {
      setErrors({ root: res.error });
    }
  };

  return (
    <ScrollView className="flex-1 p-4 bg-white" showsVerticalScrollIndicator={false}>
      {/* 1. Report Kind Selection */}
      <View className="mb-5">
        <Text className="text-sm font-semibold text-gray-800 mb-2">
          {isBangla ? 'কী ধরনের রিপোর্ট করতে চান?' : 'What kind of report is this?'} *
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {KINDS.map((k) => {
            const isSelected = kind === k.id;
            return (
              <TouchableOpacity
                key={k.id}
                onPress={() => setKind(k.id)}
                className={`flex-1 min-w-[45%] p-3 rounded-xl border items-center justify-center ${
                  isSelected
                    ? 'border-green-600 bg-green-50'
                    : 'border-gray-200 bg-gray-50'
                }`}
                activeOpacity={0.7}
              >
                <Text className="text-2xl mb-1">{k.icon}</Text>
                <Text
                  className={`text-xs text-center font-medium ${
                    isSelected ? 'text-green-800 font-bold' : 'text-gray-700'
                  }`}
                >
                  {isBangla ? k.bn : k.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 2. Urgency Selection */}
      <View className="mb-5">
        <Text className="text-sm font-semibold text-gray-800 mb-2">
          {isBangla ? 'জরুরিত্ব মাত্রা' : 'Urgency Level'} *
        </Text>
        <View className="flex-row gap-2">
          {URGENCIES.map((u) => {
            const isSelected = urgency === u.id;
            return (
              <TouchableOpacity
                key={u.id}
                onPress={() => setUrgency(u.id)}
                className={`flex-1 py-2 rounded-lg border items-center ${
                  isSelected
                    ? `${u.color} border-transparent`
                    : 'border-gray-200 bg-white'
                }`}
                activeOpacity={0.7}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected
                      ? u.id === 'low'
                        ? 'text-green-950'
                        : 'text-white'
                      : 'text-gray-700'
                  }`}
                >
                  {isBangla ? u.bn.split(' ')[0] : u.en.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 3. Link Own Pet (If Lost Kind) */}
      {kind === 'lost' && userPets.length > 0 && (
        <View className="mb-5 p-3 rounded-xl bg-green-50 border border-green-200">
          <Text className="text-sm font-semibold text-green-900 mb-1">
            {isBangla ? 'আপনার পোষা প্রাণী নির্বাচন করুন (ঐচ্ছিক)' : 'Select Your Pet Profile (Optional)'}
          </Text>
          <Text className="text-xs text-green-800 mb-2">
            {isBangla
              ? 'এটি নির্বাচন করলে প্রজাতি ও ছবি সরাসরি যুক্ত হবে।'
              : 'Auto-fills species and medical/identification records.'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => handleSelectOwnPet('')}
              className={`px-3 py-1.5 rounded-lg border ${
                petId === '' ? 'bg-green-700 border-green-700' : 'bg-white border-green-300'
              }`}
            >
              <Text className={`text-xs ${petId === '' ? 'text-white font-bold' : 'text-green-900'}`}>
                {isBangla ? 'কোনোটি নয়' : 'None'}
              </Text>
            </TouchableOpacity>
            {userPets.map((p) => {
              const isSelected = petId === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => handleSelectOwnPet(p.id)}
                  className={`px-3 py-1.5 rounded-lg border ${
                    isSelected ? 'bg-green-700 border-green-700' : 'bg-white border-green-300'
                  }`}
                >
                  <Text className={`text-xs ${isSelected ? 'text-white font-bold' : 'text-green-900'}`}>
                    🐾 {p.name} ({p.species})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 4. Species Selection */}
      <View className="mb-5">
        <Text className="text-sm font-semibold text-gray-800 mb-2">
          {isBangla ? 'প্রাণীর প্রজাতি' : 'Species'} *
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2 py-1">
          {SPECIES_LIST.map((s) => {
            const isSelected = species === s.id;
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => setSpecies(s.id)}
                className={`px-3.5 py-1.5 rounded-full border ${
                  isSelected
                    ? 'bg-green-700 border-green-700'
                    : 'bg-gray-100 border-gray-200'
                }`}
                activeOpacity={0.7}
              >
                <Text
                  className={`text-xs font-medium ${
                    isSelected ? 'text-white font-bold' : 'text-gray-700'
                  }`}
                >
                  {isBangla ? s.bn : s.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 5. Last Seen (For Lost/Found) */}
      {isLostOrFound && (
        <View className="mb-5">
          <Text className="text-sm font-semibold text-gray-800 mb-1">
            {isBangla ? 'সর্বশেষ কখন দেখা গেছে? (তারিখ ও সময়)' : 'Last Seen Time'}
          </Text>
          <TextInput
            value={lastSeenAt}
            onChangeText={setLastSeenAt}
            placeholder="2026-12-25 18:30"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-gray-50"
          />
          <Text className={`text-xs mt-1 ${errors.last_seen_at ? 'text-red-600' : 'text-gray-500'}`}>
            {errors.last_seen_at ?? t('rescue:report.lastSeenHint')}
          </Text>
        </View>
      )}

      {/* 6. Incident Location & Area */}
      <View className="mb-5">
        <PlacePicker
          label={`${t('rescue:report.pinLabel')} *`}
          value={place}
          center={district}
          onChange={handlePlace}
          error={errors.latitude}
        />
        <Text className="text-sm font-semibold text-gray-800 mt-4 mb-1">
          {isBangla ? 'বিভাগ ও জেলা' : 'Division and district'} *
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2 py-1 mb-2">
          {getDivisions().map((d) => (
            <TouchableOpacity
              key={d.id}
              onPress={() => setDistrictId(getDistrictsByDivision(d.id)[0]?.id ?? districtId)}
              accessibilityRole="radio"
              accessibilityState={{ checked: d.id === district.divisionId }}
              className={`px-3 py-3 rounded-lg border ${
                d.id === district.divisionId ? 'bg-green-700 border-green-700' : 'bg-gray-100 border-gray-200'
              }`}
              activeOpacity={0.7}
            >
              <Text className={`text-xs ${d.id === district.divisionId ? 'text-white font-bold' : 'text-gray-700 font-medium'}`}>
                {isBangla ? d.nameBn : d.nameEn}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2 py-1 mb-2">
          {getDistrictsByDivision(district.divisionId).map((d) => (
            <TouchableOpacity
              key={d.id}
              onPress={() => setDistrictId(d.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: d.id === districtId }}
              className={`px-3 py-3 rounded-lg border ${
                d.id === districtId ? 'bg-green-700 border-green-700' : 'bg-gray-100 border-gray-200'
              }`}
              activeOpacity={0.7}
            >
              <Text className={`text-xs ${d.id === districtId ? 'text-white font-bold' : 'text-gray-700 font-medium'}`}>
                {isBangla ? d.nameBn : d.nameEn}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text className="text-sm font-semibold text-gray-800 mb-1">
          {isBangla ? 'ঘটনার স্থান / এলাকা' : 'Incident Location'}
        </Text>
        <TextInput
          value={areaText}
          onChangeText={setAreaText}
          maxLength={200}
          placeholder={isBangla ? 'যেমন: মিরপুর ১০, গোল চত্বরের কাছে' : 'e.g. Mirpur 10, near roundabout'}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-gray-50 mb-2"
        />
      </View>

      {/* 7. Photos: only the chosen pet's own photo for now */}
      <View className="mb-5">
        <Text className="text-xs text-gray-500 mb-2">{t('rescue:report.noPhotos')}</Text>

        {photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
            {photos.map((src, index) => (
              <View key={index} className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200">
                <Image source={{ uri: src }} className="w-full h-full" resizeMode="cover" />
                <TouchableOpacity
                  onPress={() => handleRemovePhoto(index)}
                  className="absolute top-1 right-1 bg-black/60 rounded-full w-5 h-5 items-center justify-center"
                >
                  <Text className="text-white text-xs font-bold">✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      {/* 8. Emergency Contact Phone */}
      <View className="mb-5">
        <Text className="text-sm font-semibold text-gray-800 mb-1">
          {isBangla ? 'জরুরি যোগাযোগের ফোন নম্বর (গোপনীয়)' : 'Emergency Contact Phone (Confidential)'}
        </Text>
        <Text className="text-xs text-gray-500 mb-2">
          {isBangla
            ? 'এই নম্বরটি কেবল নিযুক্ত উদ্ধারকারী দেখতে পারবেন, পাবলিক প্ল্যাটফর্মে প্রকাশ করা হবে না।'
            : 'Shared only with verified rescuers, never public.'}
        </Text>
        <TextInput
          value={contactPhone}
          onChangeText={setContactPhone}
          placeholder="+8801XXXXXXXXX"
          keyboardType="phone-pad"
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-gray-50"
        />
        {errors.contact_phone && (
          <Text className="text-red-600 text-xs mt-1">{errors.contact_phone}</Text>
        )}
      </View>

      {/* 9. Description */}
      <View className="mb-6">
        <Text className="text-sm font-semibold text-gray-800 mb-1">
          {isBangla ? 'বিস্তারিত বিবরণ' : 'Detailed Description'}
        </Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          maxLength={1000}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          placeholder={
            isBangla
              ? 'প্রাণীর অবস্থা, আঘাতের ধরন বা শারীরিক কোনো চিহ্ন উল্লেখ করুন...'
              : 'Condition, injuries, color markings, or specific identifiers...'
          }
          className="border border-gray-300 rounded-lg p-3 text-sm text-gray-900 bg-gray-50 h-24"
        />
        {errors.description && (
          <Text className="text-red-600 text-xs mt-1">{errors.description}</Text>
        )}
      </View>

      {!!errors.root && (
        <View className="p-3 bg-red-50 rounded-lg border border-red-200 mb-4">
          <Text accessibilityRole="alert" className="text-red-700 text-sm">{errors.root}</Text>
        </View>
      )}

      {/* 10. Action Buttons */}
      <View className="flex-row gap-3 pb-8">
        {onCancel && (
          <TouchableOpacity
            onPress={onCancel}
            disabled={isSubmitting}
            className="flex-1 py-3 rounded-xl border border-gray-300 bg-white items-center justify-center"
            activeOpacity={0.7}
          >
            <Text className="text-gray-700 font-semibold">
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={isSubmitting}
          className="flex-1 py-3 rounded-xl bg-primary items-center justify-center"
          activeOpacity={0.8}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text className="text-white font-bold text-base">
              {isBangla ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
