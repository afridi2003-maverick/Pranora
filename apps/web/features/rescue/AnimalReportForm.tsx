'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Lock, MapPin, Textarea, X } from '@pranora/ui';
import { DHAKA_DISTRICT_ID, districtOptions } from '../../lib/districts';
import {
  CreateAnimalReportSchema,
  type CreateAnimalReportInput,
  type AnimalReportKind,
  type UrgencyLevel,
} from '@pranora/validation';
import type { PetRow, CreateReportPayload } from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { KIND_ICONS } from './kindIcons';

interface AnimalReportFormProps {
  userPets?: PetRow[];
  onSubmit: (payload: CreateReportPayload) => Promise<{ error?: string; reportId?: string }>;
  onCancel?: () => void;
  isSubmitting?: boolean;
}

const KINDS: { id: AnimalReportKind; bn: string; en: string }[] = [
  { id: 'injured', bn: 'আহত প্রাণী', en: 'Injured Animal' },
  { id: 'lost', bn: 'হারিয়ে যাওয়া পোষা প্রাণী', en: 'Lost Pet' },
  { id: 'found', bn: 'খুঁজে পাওয়া প্রাণী', en: 'Found Animal' },
  { id: 'abandoned', bn: 'পরিত্যক্ত প্রাণী', en: 'Abandoned Animal' },
];

const URGENCIES: { id: UrgencyLevel; bn: string; en: string; color: string }[] = [
  { id: 'critical', bn: 'খুব জরুরি (গুরুতর আহত)', en: 'Critical (Severe)', color: 'bg-emergency-600 text-white border-emergency-600' },
  { id: 'high', bn: 'উচ্চ (অবিলম্বে প্রয়োজন)', en: 'High (Immediate)', color: 'bg-warning-solid text-white border-warning-line' },
  { id: 'medium', bn: 'মাঝারি', en: 'Medium', color: 'bg-green-700 text-white border-stroke-active' },
  { id: 'low', bn: 'কম', en: 'Low', color: 'bg-app-tinted text-accent border-stroke-medium' },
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

export function AnimalReportForm({
  userPets = [],
  onSubmit,
  onCancel,
  isSubmitting = false,
}: AnimalReportFormProps) {
  const { t, isBangla, locale } = useLocale();

  const [kind, setKind] = useState<AnimalReportKind>('injured');
  const [urgency, setUrgency] = useState<UrgencyLevel>('medium');
  const [species, setSpecies] = useState<SpeciesType>('dog');
  const [petId, setPetId] = useState<string>('');
  const [lastSeenAt, setLastSeenAt] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [areaText, setAreaText] = useState<string>('');
  const [districtId, setDistrictId] = useState<number>(DHAKA_DISTRICT_ID);
  const [latitude, setLatitude] = useState<number>(23.8103); // Default: Dhaka Center
  const [longitude, setLongitude] = useState<number>(90.4125);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isStrippingExif, setIsStrippingExif] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof CreateAnimalReportInput | 'root', string>>>({});
  const formRef = useFocusFirstError<HTMLFormElement>(errors);

  // Handle linking user's existing pet when report kind is 'lost'
  const handleSelectOwnPet = (selectedPetId: string) => {
    setPetId(selectedPetId);
    const chosenPet = userPets.find((p) => p.id === selectedPetId);
    if (chosenPet) {
      setSpecies(chosenPet.species);
      if (chosenPet.photo_url) {
        setPhotos((prev) => (prev.includes(chosenPet.photo_url!) ? prev : [chosenPet.photo_url!, ...prev]));
      }
    }
  };

  // Strip EXIF / GPS metadata by re-encoding image through HTML Canvas
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsStrippingExif(true);
    const cleanDataUrls: string[] = [];

    for (let i = 0; i < Math.min(files.length, 6 - photos.length); i++) {
      const file = files[i];
      if (!file) continue;
      try {
        const cleanUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              // Scale down image if larger than 1200px
              const maxDim = 1200;
              let width = img.width;
              let height = img.height;
              if (width > maxDim || height > maxDim) {
                if (width > height) {
                  height = Math.round((height * maxDim) / width);
                  width = maxDim;
                } else {
                  width = Math.round((width * maxDim) / height);
                  height = maxDim;
                }
              }
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(event.target?.result as string);
                return;
              }
              // Drawing to canvas removes EXIF headers
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.82));
            };
            img.onerror = reject;
            img.src = event.target?.result as string;
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        cleanDataUrls.push(cleanUrl);
      } catch (err) {
        console.error('Error stripping EXIF from photo:', err);
      }
    }

    setPhotos((prev) => [...prev, ...cleanDataUrls].slice(0, 6));
    setIsStrippingExif(false);
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleGetCurrentLocation = () => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude);
          setLongitude(pos.coords.longitude);
        },
        (err) => {
          console.warn('Geolocation denied or unavailable:', err);
        }
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const payloadToValidate: CreateAnimalReportInput = {
      kind,
      urgency,
      species,
      pet_id: kind === 'lost' && petId ? petId : null,
      last_seen_at: lastSeenAt ? new Date(lastSeenAt).toISOString() : null,
      contact_phone: contactPhone || null,
      description: description || null,
      photos,
      latitude,
      longitude,
      area_text: areaText || null,
      district_id: districtId,
      upazila_id: null,
    };

    const parseResult = CreateAnimalReportSchema.safeParse(payloadToValidate);
    if (!parseResult.success) {
      const fieldErrors: Partial<Record<keyof CreateAnimalReportInput | 'root', string>> = {};
      parseResult.error.errors.forEach((err) => {
        const fieldName = err.path[0] as keyof CreateAnimalReportInput;
        fieldErrors[fieldName] = err.message;
      });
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
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6 mx-auto max-w-2xl">
      {/* Root Error */}
      {errors.root && (
        <div role="alert" className="p-4 bg-danger-soft border border-danger-line text-danger rounded-lg text-sm">
          {errors.root}
        </div>
      )}

      {/* Report Kind Selector */}
      <div>
        <label className="block text-sm font-semibold mb-2 text-content-primary">
          {isBangla ? 'কী ধরনের রিপোর্ট করতে চান?' : 'What kind of report is this?'}
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {KINDS.map((k) => {
            const Icon = KIND_ICONS[k.id];
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => setKind(k.id)}
                className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  kind === k.id
                    ? 'border-stroke-active bg-app-tinted text-accent font-bold ring-2 ring-stroke-focus'
                    : 'border-stroke-subtle hover:bg-app-elevated text-content-primary'
                }`}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
                <span className="text-sm">{isBangla ? k.bn : k.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Urgency Level Selector */}
      <div>
        <label className="block text-sm font-semibold mb-2 text-content-primary">
          {isBangla ? 'জরুরিত্ব মাত্রা' : 'Urgency Level'}
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {URGENCIES.map((u) => (
            <button
              key={u.id}
              type="button"
              aria-pressed={urgency === u.id}
              onClick={() => setUrgency(u.id)}
              className={`min-h-[48px] py-2 px-3 rounded-lg border text-sm font-semibold transition-all ${
                urgency === u.id
                  ? `${u.color} ring-2 ring-offset-1 ring-stroke-focus`
                  : 'border-stroke-subtle bg-app-card text-content-primary hover:bg-app-elevated'
              }`}
            >
              {isBangla ? u.bn : u.en}
            </button>
          ))}
        </div>
      </div>

      {/* Lost Pet Profile Link (Only for Lost Reports) */}
      {kind === 'lost' && userPets.length > 0 && (
        <Card className="p-4 bg-app-tinted border-stroke-medium">
          <label className="block text-sm font-semibold mb-1 text-accent">
            {isBangla ? 'আপনার পোষা প্রাণী নির্বাচন করুন (ঐচ্ছিক)' : 'Select Your Pet Profile (Optional)'}
          </label>
          <p className="text-sm text-content-secondary mb-2">
            {isBangla
              ? 'এটি নির্বাচন করলে প্রজাতি ও ছবি স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
              : 'Selecting a pet auto-fills species and records from its life profile.'}
          </p>
          <select aria-label={isBangla ? 'আপনার পোষা প্রাণী' : 'Your pet'}
            value={petId}
            onChange={(e) => handleSelectOwnPet(e.target.value)}
            className="w-full min-h-[48px] px-3 py-2 border rounded-lg bg-app-card text-content-primary text-sm"
          >
            <option value="">{isBangla ? '-- কোনোটি নয়' : '-- None'}</option>
            {userPets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({t(`pets:species.${p.species}`)})
              </option>
            ))}
          </select>
        </Card>
      )}

      {/* Species Selection */}
      <div>
        <label className="block text-sm font-semibold mb-2 text-content-primary">
          {isBangla ? 'প্রাণীর প্রজাতি' : 'Species'}
        </label>
        <div className="flex flex-wrap gap-2">
          {SPECIES_LIST.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={species === s.id}
              onClick={() => setSpecies(s.id)}
              className={`min-h-[48px] px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                species === s.id
                  ? 'bg-green-600 text-white border-stroke-active'
                  : 'border-stroke-subtle bg-app-elevated text-content-primary hover:border-stroke-medium'
              }`}
            >
              {isBangla ? s.bn : s.en}
            </button>
          ))}
        </div>
      </div>

      {/* Last Seen At (For Lost/Found) */}
      {(kind === 'lost' || kind === 'found') && (
        <div>
          <label htmlFor="animal-report-form-1" className="block text-sm font-semibold mb-1 text-content-primary">
            {isBangla ? 'সর্বশেষ কখন দেখা গেছে?' : 'Last Seen Time'}
          </label>
          <input id="animal-report-form-1"
            type="datetime-local"
            value={lastSeenAt}
            onChange={(e) => setLastSeenAt(e.target.value)}
            className="w-full min-h-[48px] px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
          />
        </div>
      )}

      {/* Location & Area Details */}
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-content-primary">
          {isBangla ? 'ঘটনার স্থান / এলাকা' : 'Incident Location'}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="animal-report-form-2" className="block text-sm font-medium mb-1 text-content-secondary">
              {isBangla ? 'জেলা' : 'District'}
            </label>
            <select id="animal-report-form-2"
              value={districtId}
              onChange={(e) => setDistrictId(Number(e.target.value))}
              className="w-full min-h-[48px] px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
            >
              {districtOptions(isBangla).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="animal-report-form-3" className="block text-sm font-medium mb-1 text-content-secondary">
              {isBangla ? 'নির্দিষ্ট এলাকা / ল্যান্ডমার্ক' : 'Specific Area / Landmark'}
            </label>
            <Input id="animal-report-form-3"
              placeholder={isBangla ? 'যেমন: মিরপুর ১০, গোল চত্বরের উত্তর পাশে' : 'e.g. Mirpur 10, north of roundabout'}
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={handleGetCurrentLocation}>
            <MapPin className="h-4 w-4" aria-hidden="true" />
            {isBangla ? 'বর্তমান অবস্থান ব্যবহার করুন' : 'Use Current GPS Location'}
          </Button>
          <span className="text-sm text-content-secondary">
            {formatNumber(latitude, locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}, {formatNumber(longitude, locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
          </span>
        </div>
      </div>

      {/* Photo Upload with EXIF-Stripping Privacy Notice */}
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
          <label className="block text-sm font-semibold text-content-primary">
            {isBangla ? 'ছবি আপলোড করুন (সর্বোচ্চ ৬টি)' : 'Upload Photos (Max 6)'}
          </label>
          <span className="flex items-center gap-1 text-sm font-medium text-accent">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {isBangla ? 'EXIF/GPS স্বয়ংক্রিয়ভাবে সরানো হয়' : 'EXIF/GPS metadata stripped'}
          </span>
        </div>
        <p className="text-sm text-content-secondary mb-2">
          {isBangla
            ? 'প্রাণীর অবস্থান ও আপনার গোপনীয়তা রক্ষায় ছবির অভ্যন্তরীণ মেটাডেটা স্বয়ংক্রিয়ভাবে মুছে ফেলা হবে।'
            : 'Images are re-encoded on-device to remove sensitive GPS and device metadata.'}
        </p>

        <input aria-label={isBangla ? 'ছবি যোগ করুন' : 'Add photos'}
          type="file"
          accept="image/*"
          multiple
          onChange={handlePhotoUpload}
          disabled={photos.length >= 6 || isStrippingExif}
          className="block w-full text-sm text-content-secondary file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-app-tinted file:text-accent hover:file:bg-app-tinted"
        />

        {isStrippingExif && (
          <p className="text-sm text-warning mt-1">
            {isBangla ? 'মেটাডেটা সরানো ও ছবি প্রসেসিং হচ্ছে...' : 'Processing and stripping metadata...'}
          </p>
        )}

        {/* Thumbnail Preview */}
        {photos.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
            {photos.map((src, idx) => (
              <div key={idx} className="relative rounded-lg overflow-hidden border border-stroke-subtle aspect-square">
                <img src={src} alt="Uploaded preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(idx)}
                  aria-label={t('dash-work:common.removePhoto', { number: formatNumber(idx + 1, locale) })}
                  className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
                    <X className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Contact Phone (Never Public) */}
      <div>
        <label htmlFor="animal-report-form-5" className="block text-sm font-semibold mb-1 text-content-primary">
          {isBangla ? 'জরুরি যোগাযোগের ফোন নম্বর (গোপনীয়)' : 'Emergency Contact Phone (Confidential)'}
        </label>
        <p className="text-sm text-content-secondary mb-2">
          {isBangla
            ? 'এই নম্বরটি সর্বসাধারণের কাছে কখনো প্রকাশ করা হবে না; কেবল নিযুক্ত উদ্ধারকারী বা শেল্টার এটি দেখতে পারবে।'
            : 'This number is never public. It is shared only with verified responders.'}
        </p>
        <Input
          id="animal-report-form-5"
          type="tel"
          error={errors.contact_phone && t(errors.contact_phone)}
          placeholder="+8801XXXXXXXXX"
          value={contactPhone}
          onChange={(e) => setContactPhone(e.target.value)}
        />
      </div>

      {/* Description */}
      <div>
        <label htmlFor="animal-report-form-4" className="block text-sm font-semibold mb-1 text-content-primary">
          {isBangla ? 'বিস্তারিত বিবরণ' : 'Detailed Description'}
        </label>
        <Textarea id="animal-report-form-4"
          rows={4}
          error={errors.description && t(errors.description)}
          placeholder={
            isBangla
              ? 'প্রাণীর শারীরিক অবস্থা, আঘাতের ধরন বা কোনো বিশেষ চিহ্ন লিখুন...'
              : "Describe the animal's condition, injury, color marks, or specific identifiers..."
          }
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-stroke-subtle">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            {isBangla ? 'বাতিল' : 'Cancel'}
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={isSubmitting || isStrippingExif}>
          {isSubmitting
            ? isBangla ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...'
            : isBangla ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
        </Button>
      </div>
    </form>
  );
}
