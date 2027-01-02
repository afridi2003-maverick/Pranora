'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { readDhakaTime, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Lock, Textarea } from '@pranora/ui';
import { DHAKA_DISTRICT_ID, districtOptions } from '../../lib/districts';
import { LocationPicker } from '../map/LocationPicker';
import { PhotoField } from '../provider/PhotoField';
import {
  CreateAnimalReportSchema,
  type CreateAnimalReportInput,
  type AnimalReportKind,
  type UrgencyLevel,
} from '@pranora/validation';
import { DISTRICTS, type PetRow, type CreateReportPayload } from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { useCanReportLost } from '../../hooks/useCanReportLost';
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

const MAX_PHOTOS = 6;

export function AnimalReportForm({
  userPets = [],
  onSubmit,
  onCancel,
  isSubmitting = false,
}: AnimalReportFormProps) {
  const { t, isBangla, locale } = useLocale();
  const canReportLost = useCanReportLost();

  const [kind, setKind] = useState<AnimalReportKind>('injured');
  const [urgency, setUrgency] = useState<UrgencyLevel>('medium');
  const [species, setSpecies] = useState<SpeciesType>('dog');
  const [petId, setPetId] = useState<string>('');
  const [lastSeenAt, setLastSeenAt] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [areaText, setAreaText] = useState<string>('');
  const [districtId, setDistrictId] = useState<number>(DHAKA_DISTRICT_ID);
  // Empty until the person sets it: a made-up place would send rescuers the wrong way
  const [place, setPlace] = useState<{ lat: number; lng: number } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isReadingPhotos, setIsReadingPhotos] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof CreateAnimalReportInput | 'root', string>>>({});
  const formRef = useFocusFirstError<HTMLFormElement>(errors);

  // Handle linking user's existing pet when report kind is 'lost'
  const handleSelectOwnPet = (selectedPetId: string) => {
    const lastPhoto = userPets.find((p) => p.id === petId)?.photo_url;
    const chosenPet = userPets.find((p) => p.id === selectedPetId);
    setPetId(selectedPetId);
    if (chosenPet) setSpecies(chosenPet.species);
    // The photo of the pet chosen before would send people after the wrong animal
    setPhotos((prev) => {
      const own = prev.filter((src) => src !== lastPhoto && src !== chosenPet?.photo_url);
      return chosenPet?.photo_url && own.length < MAX_PHOTOS ? [chosenPet.photo_url, ...own] : own;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    if (!place) {
      setErrors({ latitude: t('map:pin.required') });
      return;
    }
    // The field is only shown for these two
    const seenAt = kind === 'lost' || kind === 'found' ? readDhakaTime(lastSeenAt) : null;
    if (seenAt && seenAt.getTime() > Date.now()) {
      setErrors({ last_seen_at: t('rescue:report.lastSeenFuture') });
      return;
    }

    const payloadToValidate: CreateAnimalReportInput = {
      kind,
      urgency,
      species,
      pet_id: kind === 'lost' && petId ? petId : null,
      last_seen_at: seenAt?.toISOString() ?? null,
      contact_phone: contactPhone || null,
      description: description || null,
      photos,
      latitude: place.lat,
      longitude: place.lng,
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
          {KINDS.filter((k) => canReportLost || k.id !== 'lost').map((k) => {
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
        {!canReportLost && (
          <p className="mt-2 text-sm text-content-secondary">
            {t('rescue:report.ownersOnly')}{' '}
            <Link
              href={`/${locale}/onboarding/roles`}
              className="font-semibold text-accent hover:underline"
            >
              {t('rescue:report.becomeOwner')}
            </Link>
          </p>
        )}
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
            aria-invalid={Boolean(errors.last_seen_at)}
            aria-describedby={errors.last_seen_at ? 'animal-report-form-1-error' : undefined}
            className="w-full min-h-[48px] px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
          />
          {errors.last_seen_at && (
            <p id="animal-report-form-1-error" role="alert" className="mt-1 text-sm text-danger">
              {errors.last_seen_at}
            </p>
          )}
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
              maxLength={200}
              placeholder={isBangla ? 'যেমন: মিরপুর ১০, গোল চত্বরের উত্তর পাশে' : 'e.g. Mirpur 10, north of roundabout'}
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
            />
          </div>
        </div>
        <LocationPicker
          label={t('rescue:report.pinLabel')}
          value={place}
          center={DISTRICTS.find((d) => d.id === districtId) ?? DISTRICTS[0]!}
          onChange={setPlace}
          error={errors.latitude}
        />
      </div>

      {/* Photos */}
      <div>
        <PhotoField
          label={isBangla ? 'ছবি আপলোড করুন (সর্বোচ্চ ৬টি)' : 'Upload Photos (Max 6)'}
          photos={photos}
          max={MAX_PHOTOS}
          onChange={setPhotos}
          onReading={setIsReadingPhotos}
        />
        <p className="mt-2 flex items-start gap-1.5 text-sm text-content-secondary">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {isBangla
            ? 'ছবির ভেতরের অবস্থান ও ডিভাইসের তথ্য স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।'
            : 'Location and device details inside the photos are removed automatically.'}
        </p>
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
          maxLength={1000}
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
        <Button type="submit" variant="primary" disabled={isSubmitting || isReadingPhotos}>
          {isSubmitting
            ? isBangla ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...'
            : isBangla ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
        </Button>
      </div>
    </form>
  );
}
