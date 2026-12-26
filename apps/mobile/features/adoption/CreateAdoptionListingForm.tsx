import React, { useState } from 'react';
import { Image, Switch, StyleSheet } from 'react-native';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import type { CreateListingPayload, EligiblePetItem } from '@pranora/api';
import type { SpeciesType, PetGender } from '@pranora/types';
import { DistrictPicker, useListingText } from './common';

interface CreateAdoptionListingFormProps {
  userRole: 'shelter' | 'adoption_lister' | 'admin';
  shelterId?: string | null;
  pets: EligiblePetItem[];
  onSubmitListing: (payload: CreateListingPayload) => Promise<{ success: boolean; error?: string }>;
  onCancel?: () => void;
}

export function CreateAdoptionListingForm({
  userRole,
  shelterId = null,
  pets,
  onSubmitListing,
  onCancel,
}: CreateAdoptionListingFormProps) {
  const { t, isBangla } = useLocale();
  const text = useListingText();

  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [species, setSpecies] = useState<SpeciesType>('dog');
  const [gender, setGender] = useState<PetGender>('unknown');
  const [ageMonths, setAgeMonths] = useState<number | ''>('');
  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [isVaccinated, setIsVaccinated] = useState(false);
  const [isNeutered, setIsNeutered] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  /** The title filled in for the last animal, so choosing another one can replace it. */
  const [suggested, setSuggested] = useState({ bn: '', en: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSelectPet = (pet: EligiblePetItem) => {
    if (pet.has_active_listing) return;

    setSelectedPetId(pet.id);
    setSpecies(pet.species);
    setGender(pet.gender);
    setAgeMonths(pet.age_months ?? '');
    setIsVaccinated(false);
    setIsNeutered(pet.is_neutered ?? false);

    setPhotos(pet.photo_url ? [pet.photo_url] : []);
    setStatusMessage(null);

    const next = {
      bn: `${pet.name} নতুন ঘর খুঁজছে`,
      en: `${pet.name} is looking for a home`,
    };
    if (!titleBn || titleBn === suggested.bn) setTitleBn(next.bn);
    if (!titleEn || titleEn === suggested.en) setTitleEn(next.en);
    setSuggested(next);
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    setStatusMessage(null);

    if (!selectedPetId) {
      setStatusMessage({
        type: 'error',
        text: isBangla ? 'একটি পোষা প্রাণীর প্রোফাইল বেছে নিন' : 'Please select a pet profile',
      });
      return;
    }

    if (!titleBn.trim() && !titleEn.trim()) {
      setStatusMessage({ type: 'error', text: t('adoption:validation.title_required') });
      return;
    }

    if (districtId === null) {
      setStatusMessage({ type: 'error', text: t('adoption:validation.district_required') });
      return;
    }

    const payload: CreateListingPayload = {
      pet_id: selectedPetId,
      shelter_id: shelterId,
      species,
      gender,
      age_months: ageMonths === '' ? null : Number(ageMonths),
      title_bn: titleBn.trim() || null,
      title_en: titleEn.trim() || null,
      description_bn: descriptionBn.trim() || null,
      description_en: descriptionEn.trim() || null,
      photos,
      is_vaccinated: isVaccinated,
      is_neutered: isNeutered,
      district_id: districtId,
      status: 'available',
    };

    setIsSubmitting(true);
    try {
      const res = await onSubmitListing(payload);
      if (!res.success) {
        setStatusMessage({
          type: 'error',
          text: res.error || (isBangla ? 'তালিকা তৈরি ব্যর্থ হয়েছে' : 'Failed to create listing'),
        });
        return;
      }

      // Ready for the next animal, so the same one is not sent twice
      setSelectedPetId('');
      setTitleBn('');
      setTitleEn('');
      setDescriptionBn('');
      setDescriptionEn('');
      setPhotos([]);
      setStatusMessage({
        type: 'success',
        text: isBangla ? 'দত্তক তালিকা প্রকাশিত হয়েছে!' : 'Adoption listing published!',
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: isBangla ? 'সার্ভারে সমস্যা হয়েছে' : 'Server error occurred',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* 1. Verification status banner */}
      <View style={[styles.banner, styles.verifiedBanner]}>
        <View style={styles.bannerContent}>
          <Text style={styles.bannerTitle}>{t(`adoption:create.as.${userRole}`)}</Text>
          <Text style={styles.bannerSubtext}>{t('adoption:create.listerNote')}</Text>
        </View>
      </View>

      {/* 2. Step 1: Pet Picker */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          {isBangla ? '১. পোষা প্রাণীর প্রোফাইল নির্বাচন' : '1. Select Pet Profile'}
        </Text>
        <Text style={styles.sectionSubtitle}>
          {isBangla ? 'প্রোফাইল বেছে নিলে তথ্য স্বয়ংক্রিয়ভাবে যুক্ত হবে।' : 'Select a profile to auto-populate info.'}
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.petScroll}>
          {pets.map((pet) => {
            const isSelected = selectedPetId === pet.id;
            return (
              <TouchableOpacity
                key={pet.id}
                onPress={() => handleSelectPet(pet)}
                disabled={pet.has_active_listing}
                style={[
                  styles.petCard,
                  isSelected && styles.petCardSelected,
                  pet.has_active_listing && styles.petCardDisabled,
                ]}
              >
                {pet.photo_url ? (
                  <Image source={{ uri: pet.photo_url }} style={styles.petImage} />
                ) : (
                  <View style={styles.petPlaceholder}>
                    <Text style={styles.petPlaceholderText}>🐾</Text>
                  </View>
                )}
                <Text style={styles.petName} numberOfLines={1}>
                  {pet.name}
                </Text>
                <Text style={styles.petSub}>
                  {text.species(pet.species)} · {text.age(pet.age_months)}
                </Text>
                {pet.has_active_listing && (
                  <Text style={styles.alreadyListedText}>
                    {isBangla ? 'ইতিমধ্যে তালিকাভুক্ত' : 'Already listed'}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 3. Step 2: Listing Info */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          {isBangla ? '২. দ্বিভাষিক শিরোনাম ও বিবরণ' : '2. Bilingual Titles & Description'}
        </Text>

        <Text style={styles.fieldLabel}>{isBangla ? 'শিরোনাম (বাংলা)' : 'Title (Bangla)'}</Text>
        <TextInput
          style={styles.input}
          value={titleBn}
          maxLength={100}
          onChangeText={setTitleBn}
          placeholder="যেমন: টফি - শান্ত ও চঞ্চল কুকুরছানা"
          placeholderTextColor="#9ca3af"
        />

        <Text style={styles.fieldLabel}>{isBangla ? 'শিরোনাম (ইংরেজি)' : 'Title (English)'}</Text>
        <TextInput
          style={styles.input}
          value={titleEn}
          maxLength={100}
          onChangeText={setTitleEn}
          placeholder="e.g. Toffee - Gentle & Playful Deshi Pup"
          placeholderTextColor="#9ca3af"
        />

        <Text style={styles.fieldLabel}>{isBangla ? 'বিবরণ (বাংলা)' : 'Description (Bangla)'}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={descriptionBn}
          maxLength={2000}
          onChangeText={setDescriptionBn}
          placeholder="প্রাণীটির আচরণ, স্বভাব ও পছন্দের তথ্য..."
          placeholderTextColor="#9ca3af"
          multiline
          numberOfLines={3}
        />

        <Text style={styles.fieldLabel}>{isBangla ? 'বিবরণ (ইংরেজি)' : 'Description (English)'}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={descriptionEn}
          maxLength={2000}
          onChangeText={setDescriptionEn}
          placeholder="Temperament, behavior, habits..."
          placeholderTextColor="#9ca3af"
          multiline
          numberOfLines={3}
        />
      </View>

      {/* 4. Step 3: Location & Health */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          {isBangla ? '৩. এলাকা ও স্বাস্থ্য তথ্য' : '3. Area & Health Information'}
        </Text>
        <Text style={styles.sectionSubtitle}>
          {isBangla ? 'নিরাপত্তার স্বার্থে কেবল জেলা দেখানো হয়।' : 'Only the district is shown, never a home address.'}
        </Text>

        <Text style={styles.fieldLabel}>{isBangla ? 'জেলা / District' : 'District'}</Text>
        <DistrictPicker value={districtId} onChange={setDistrictId} />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>💉 {isBangla ? 'ভ্যাকসিন দেওয়া আছে' : 'Vaccinated'}</Text>
          <Switch value={isVaccinated} onValueChange={setIsVaccinated} />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>✂️ {isBangla ? 'নিউটার্ড / স্পেড' : 'Neutered / Spayed'}</Text>
          <Switch value={isNeutered} onValueChange={setIsNeutered} />
        </View>
      </View>

      {/* 5. Photos */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          {isBangla ? '৪. ছবি' : '4. Photos'}
        </Text>

        <Text style={styles.sectionSubtitle}>{t('adoption:create.photoNote')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosScroll}>
          {photos.map((uri, idx) => (
            <View key={idx} style={styles.photoContainer}>
              <Image source={{ uri }} style={styles.photoThumb} />
              <TouchableOpacity
                style={styles.removePhotoButton}
                onPress={() => handleRemovePhoto(idx)}
              >
                <Text style={styles.removePhotoText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}

        </ScrollView>
      </View>

      {/* Status Feedback */}
      {statusMessage && (
        <View
          style={[
            styles.feedback,
            statusMessage.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
          ]}
        >
          <Text
            style={[
              styles.feedbackText,
              statusMessage.type === 'success'
                ? styles.feedbackTextSuccess
                : styles.feedbackTextError,
            ]}
          >
            {statusMessage.text}
          </Text>
        </View>
      )}

      {/* 6. Actions */}
      <View style={styles.actionsRow}>
        {onCancel && (
          <TouchableOpacity style={styles.cancelButton} onPress={onCancel} disabled={isSubmitting}>
            <Text style={styles.cancelButtonText}>{isBangla ? 'বাতিল' : 'Cancel'}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.publishButton, isSubmitting && styles.disabledButton]}
          onPress={() => void handleSubmit()}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.publishButtonText}>
              {isBangla ? 'তালিকা প্রকাশ করুন' : 'Publish Listing'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  banner: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  verifiedBanner: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  bannerContent: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065f46',
  },
  bannerSubtext: {
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  petScroll: {
    flexDirection: 'row',
    marginTop: 6,
  },
  petCard: {
    width: 120,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 8,
    marginRight: 10,
    backgroundColor: '#ffffff',
  },
  petCardSelected: {
    borderColor: '#059669',
    backgroundColor: '#ecfdf5',
  },
  petCardDisabled: {
    opacity: 0.5,
    backgroundColor: '#f3f4f6',
  },
  petImage: {
    width: '100%',
    height: 70,
    borderRadius: 6,
    marginBottom: 6,
  },
  petPlaceholder: {
    width: '100%',
    height: 70,
    backgroundColor: '#f3f4f6',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  petPlaceholderText: {
    fontSize: 24,
  },
  petName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  petSub: {
    fontSize: 10,
    color: '#6b7280',
    marginTop: 2,
  },
  alreadyListedText: {
    fontSize: 9,
    color: '#b45309',
    fontWeight: '600',
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#ffffff',
  },
  textArea: {
    minHeight: 65,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1f2937',
  },
  photosScroll: {
    flexDirection: 'row',
    marginTop: 6,
  },
  photoContainer: {
    position: 'relative',
    marginRight: 10,
  },
  photoThumb: {
    width: 75,
    height: 75,
    borderRadius: 8,
  },
  removePhotoButton: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#1f2937',
    borderRadius: 12,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  feedback: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: '#d1fae5',
    borderColor: '#a7f3d0',
  },
  feedbackError: {
    backgroundColor: '#ffe4e6',
    borderColor: '#fecdd3',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackTextSuccess: {
    color: '#065f46',
  },
  feedbackTextError: {
    color: '#9f1239',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  cancelButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  cancelButtonText: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '600',
  },
  publishButton: {
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  disabledButton: {
    opacity: 0.5,
  },
  publishButtonText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: '700',
  },
});
