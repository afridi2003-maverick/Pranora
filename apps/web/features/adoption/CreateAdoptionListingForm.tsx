'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Card,
  Button,
  Input,
  ShieldCheck,
  AlertTriangle,
  Check,
  Syringe,
  Scissors,
} from '@pranora/ui';
import type { CreateListingPayload, EligiblePetItem } from '@pranora/api';
import type { SpeciesType, PetGender } from '@pranora/types';
import { PhotoField } from '../provider/PhotoField';
import { districtOptions, DHAKA_DISTRICT_ID } from '../../lib/districts';

interface CreateAdoptionListingFormProps {
  isApprovedLister?: boolean;
  userRole?: 'shelter' | 'adoption_lister' | 'admin' | 'owner';
  shelterId?: string | null;
  pets: EligiblePetItem[];
  onSubmitListing?: (payload: CreateListingPayload) => Promise<{ success: boolean; error?: string }>;
  onCancel?: () => void;
}

const MAX_PHOTOS = 10;

export function CreateAdoptionListingForm({
  isApprovedLister = true,
  userRole = 'shelter',
  shelterId = null,
  pets,
  onSubmitListing,
  onCancel,
}: CreateAdoptionListingFormProps) {
  const { t, isBangla } = useLocale();

  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [species, setSpecies] = useState<SpeciesType>('dog');
  const [gender, setGender] = useState<PetGender>('unknown');
  const [ageMonths, setAgeMonths] = useState<number | ''>('');
  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [districtId, setDistrictId] = useState<number>(DHAKA_DISTRICT_ID);
  const [isVaccinated, setIsVaccinated] = useState(false);
  const [isNeutered, setIsNeutered] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isReadingPhotos, setIsReadingPhotos] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  /** What was filled in for the last pet, so choosing another one can replace it. */
  const [suggested, setSuggested] = useState({ bn: '', en: '' });

  // Auto-populate when a pet profile is picked
  const handleSelectPet = (pet: EligiblePetItem) => {
    if (pet.has_active_listing) return;

    setSelectedPetId(pet.id);
    setSpecies(pet.species);
    setGender(pet.gender);
    setAgeMonths(pet.age_months ?? '');
    // Not known from the profile, and it must not carry over from the last pet
    setIsVaccinated(false);
    setIsNeutered(pet.is_neutered ?? false);

    const lastPhoto = pets.find((p) => p.id === selectedPetId)?.photo_url;
    setPhotos((prev) => {
      const own = prev.filter((src) => src !== lastPhoto && src !== pet.photo_url);
      return pet.photo_url && own.length < MAX_PHOTOS ? [pet.photo_url, ...own] : own;
    });

    const next = {
      bn: `${pet.name} নতুন ঘর খুঁজছে`,
      en: `${pet.name} is looking for a home`,
    };
    if (!titleBn || titleBn === suggested.bn) setTitleBn(next.bn);
    if (!titleEn || titleEn === suggested.en) setTitleEn(next.en);
    setSuggested(next);
  };

  const handleSubmit = async (targetStatus: 'available' | 'draft') => {
    setStatusMessage(null);

    if (!selectedPetId) {
      setStatusMessage({
        type: 'error',
        text: isBangla ? 'অনুগ্রহ করে একটি পোষা প্রাণীর প্রোফাইল বেছে নিন' : 'Please select a pet profile',
      });
      return;
    }

    if (!titleBn.trim() && !titleEn.trim()) {
      setStatusMessage({ type: 'error', text: t('adoption:validation.title_required') });
      return;
    }

    if (!districtId) {
      setStatusMessage({
        type: 'error',
        text: isBangla ? 'অনুগ্রহ করে জেলা নির্বাচন করুন' : 'Please select a district',
      });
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
      status: targetStatus,
    };

    setIsSubmitting(true);
    try {
      if (onSubmitListing) {
        const res = await onSubmitListing(payload);
        if (!res.success) {
          setStatusMessage({
            type: 'error',
            text: res.error || (isBangla ? 'তালিকা তৈরি করা যায়নি' : 'Failed to create listing'),
          });
          return;
        }
      }

      // The same pet cannot be listed twice
      setSelectedPetId('');
      setStatusMessage({
        type: 'success',
        text:
          targetStatus === 'available'
            ? isBangla
              ? 'দত্তক তালিকা সফলভাবে প্রকাশিত হয়েছে!'
              : 'Adoption listing published successfully!'
            : isBangla
            ? 'দত্তক তালিকা খসড়া হিসেবে সংরক্ষিত হয়েছে!'
            : 'Adoption listing saved as draft!',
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
    <div className="max-w-3xl mx-auto space-y-6">
      {/* 1. Lister Verification Status Banner */}
      <Card
        className={`p-4 border ${
          isApprovedLister
            ? 'bg-app-tinted border-stroke-medium text-accent'
            : 'bg-warning-soft border-warning-line text-warning'
        }`}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xl">{isApprovedLister ? <ShieldCheck className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}</span>
            <div>
              <p className="font-semibold text-sm">
                {isApprovedLister
                  ? isBangla
                    ? `অনুমোদিত লিস্টার প্রোফাইল (${userRole === 'shelter' ? 'ভেরিফাইড আশ্রয়কেন্দ্র' : 'অনুমোদিত ব্যক্তি'})`
                    : `Approved Lister Profile (${userRole === 'shelter' ? 'Verified Shelter' : 'Approved Individual'})`
                  : isBangla
                  ? 'দত্তক তালিকা তৈরির অনুমোদন প্রয়োজন'
                  : 'Lister Approval Required'}
              </p>
              <p className="text-xs opacity-80">
                {isApprovedLister
                  ? isBangla
                    ? 'ভুয়া ও অননুমোদিত কেনাবেচা রোধে কেবল যাচাইকৃত প্রোফাইল দত্তকের জন্য তালিকাভুক্ত করতে পারে।'
                    : 'Only verified shelters and approved individuals can publish listings to prevent illicit breeding.'
                  : isBangla
                  ? 'দত্তক তালিকা পোস্ট করার জন্য আপনার প্রোফাইলটি ভেরিফাইড আশ্রয়কেন্দ্র বা লিস্টার হিসেবে অনুমোদিত হতে হবে।'
                  : 'You must have a verified shelter or approved adoption lister role to publish listings.'}
              </p>
            </div>
          </div>
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase ${
              isApprovedLister
                ? 'bg-app-tinted text-accent'
                : 'bg-warning-soft text-warning'
            }`}
          >
            {isApprovedLister
              ? isBangla ? 'অনুমোদিত' : 'Verified'
              : isBangla ? 'অপেক্ষমাণ' : 'Pending'}
          </span>
        </div>
      </Card>

      {/* 2. Step 1: Select Pet Profile */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {isBangla ? '১. পোষা প্রাণীর প্রোফাইল নির্বাচন করুন' : '1. Select Pet Profile'}
          </h2>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'প্রাণীর বিদ্যমান প্রোফাইল বেছে নিন। তথ্য স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
              : 'Choose an existing pet profile to auto-populate species, age, and photos.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {pets.map((pet) => {
            const isSelected = selectedPetId === pet.id;
            return (
              <button
                key={pet.id}
                type="button"
                aria-pressed={isSelected}
                disabled={pet.has_active_listing}
                onClick={() => handleSelectPet(pet)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                  pet.has_active_listing
                    ? 'opacity-50 cursor-not-allowed bg-app-elevated border-stroke-medium'
                    : isSelected
                    ? 'border-stroke-active bg-app-tinted shadow-sm ring-2 ring-stroke-focus'
                    : 'border-stroke-subtle hover:border-stroke-medium bg-app-card'
                }`}
              >
                {pet.photo_url && (
                  <img
                    src={pet.photo_url}
                    alt={pet.name}
                    className="w-full h-28 object-cover rounded-lg mb-2"
                  />
                )}
                <span className="flex items-center justify-between">
                  <span className="font-bold text-sm text-content-primary">{pet.name}</span>
                  <span className="text-xs capitalize font-medium text-content-secondary">
                    {t(`pets:species.${pet.species}`)}
                  </span>
                </span>
                <span className="block text-xs text-content-secondary mt-0.5">
                  {pet.age_months !== null && <>{formatNumber(pet.age_months, isBangla ? 'bn' : 'en')} {isBangla ? 'মাস' : 'months'} · </>}
                  {t(`pets:gender.${pet.gender}`)}
                </span>
                {pet.has_active_listing && (
                  <span className="inline-block mt-1 text-[10px] font-bold text-warning">
                    {isBangla ? 'ইতিমধ্যে তালিকাভুক্ত' : 'Already Listed'}
                  </span>
                )}
                {isSelected && (
                  <span className="absolute top-2 right-2 bg-green-600 text-white rounded-full p-1 text-xs">
                    <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* 3. Step 2: Listing Details */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {isBangla ? '২. তালিকার বিবরণ (দ্বিভাষিক)' : '2. Listing Details (Bilingual)'}
          </h2>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'বাংলা ও ইংরেজিতে শিরোনাম এবং বিস্তারিত তথ্য দিন।'
              : 'Provide titles and detailed descriptions in Bangla and English.'}
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="create-adoption-listing-form-1" className="block text-xs font-semibold text-content-primary mb-1">
              {isBangla ? 'শিরোনাম (বাংলা)' : 'Title (Bangla)'}
            </label>
            <Input id="create-adoption-listing-form-1"
              value={titleBn}
              onChange={(e) => setTitleBn(e.target.value)}
              placeholder="যেমন: টফি - শান্ত ও আদুরে ছানা"
            />
          </div>

          <div>
            <label htmlFor="create-adoption-listing-form-2" className="block text-xs font-semibold text-content-primary mb-1">
              {isBangla ? 'শিরোনাম (ইংরেজি)' : 'Title (English)'}
            </label>
            <Input id="create-adoption-listing-form-2"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="e.g. Toffee - Gentle & Playful Deshi Pup"
            />
          </div>

          <div>
            <label htmlFor="create-adoption-listing-form-3" className="block text-xs font-semibold text-content-primary mb-1">
              {isBangla ? 'বিবরণ (বাংলা)' : 'Description (Bangla)'}
            </label>
            <textarea id="create-adoption-listing-form-3"
              rows={3}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stroke-subtle bg-transparent text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              value={descriptionBn}
              onChange={(e) => setDescriptionBn(e.target.value)}
              placeholder="প্রাণীটির স্বভাব, খাদ্যভ্যাস, আচরণ ও পরিবারের প্রয়োজনীয়তা..."
            />
          </div>

          <div>
            <label htmlFor="create-adoption-listing-form-4" className="block text-xs font-semibold text-content-primary mb-1">
              {isBangla ? 'বিবরণ (ইংরেজি)' : 'Description (English)'}
            </label>
            <textarea id="create-adoption-listing-form-4"
              rows={3}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stroke-subtle bg-transparent text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              placeholder="Temperament, habits, friendly with kids/other pets..."
            />
          </div>
        </div>
      </Card>

      {/* 4. Step 3: Location & Health Details */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {isBangla ? '৩. এলাকা ও স্বাস্থ্য তথ্য' : '3. Area & Health Information'}
          </h2>
          <p className="text-xs text-content-secondary">
            {isBangla
              ? 'নিরাপত্তার জন্য শুধু জেলা দেখানো হয়। বিবরণে বাড়ির ঠিকানা লিখবেন না।'
              : 'For safety, only the district is shown. Do not write a home address in the description.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="create-adoption-listing-form-5" className="block text-xs font-semibold text-content-primary mb-1">
              {isBangla ? 'জেলা / District *' : 'District *'}
            </label>
            <select id="create-adoption-listing-form-5"
              value={districtId}
              onChange={(e) => setDistrictId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stroke-subtle bg-app-card text-content-primary"
            >
              {districtOptions(isBangla).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

        </div>

        <div className="flex items-center gap-6 pt-2">
          <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-content-primary">
            <input
              type="checkbox"
              checked={isVaccinated}
              onChange={(e) => setIsVaccinated(e.target.checked)}
              className="w-4 h-4 text-accent rounded"
            />
            <span><Syringe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'ভ্যাকসিন দেওয়া আছে' : 'Vaccinated'}</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-content-primary">
            <input
              type="checkbox"
              checked={isNeutered}
              onChange={(e) => setIsNeutered(e.target.checked)}
              className="w-4 h-4 text-accent rounded"
            />
            <span><Scissors className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নিউটার্ড / স্পেড' : 'Neutered / Spayed'}</span>
          </label>
        </div>
      </Card>

      {/* 5. Step 4: Photos with EXIF Stripping */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-content-primary">{isBangla ? '৪. ছবি' : '4. Photos'}</h2>
          <p className="text-xs text-content-secondary">
            {isBangla
              ? 'ছবির ভেতরের অবস্থান ও ডিভাইসের তথ্য স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।'
              : 'Location and device details inside the photos are removed automatically.'}
          </p>
        </div>

        <PhotoField
          label={isBangla ? 'ছবি যোগ করুন (সর্বোচ্চ ১০টি)' : 'Add photos (max 10)'}
          photos={photos}
          max={MAX_PHOTOS}
          onChange={setPhotos}
          onReading={setIsReadingPhotos}
        />
      </Card>

      {/* Status Feedback */}
      {statusMessage && (
        <div
          role={statusMessage.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-lg text-sm font-semibold ${
            statusMessage.type === 'success'
              ? 'bg-app-tinted text-accent border border-stroke-medium'
              : 'bg-danger-soft text-danger border border-danger-line'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* 6. Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            {isBangla ? 'বাতিল' : 'Cancel'}
          </Button>
        )}

        <Button
          variant="secondary"
          onClick={() => handleSubmit('draft')}
          disabled={isSubmitting || isReadingPhotos || !isApprovedLister}
        >
          {isBangla ? 'খসড়া সংরক্ষণ করুন' : 'Save as Draft'}
        </Button>

        <Button
          variant="primary"
          onClick={() => handleSubmit('available')}
          disabled={isSubmitting || isReadingPhotos || !isApprovedLister}
        >
          {isSubmitting
            ? isBangla ? 'প্রকাশ করা হচ্ছে...' : 'Publishing...'
            : isBangla ? 'তালিকা প্রকাশ করুন' : 'Publish Listing'}
        </Button>
      </div>
    </div>
  );
}
