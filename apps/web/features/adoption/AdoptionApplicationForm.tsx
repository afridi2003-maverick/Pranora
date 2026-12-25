'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Card, Button, Check, Handshake, MapPin, PawPrint, ShieldCheck } from '@pranora/ui';
import type { AdoptionListingRow, CreateApplicationPayload } from '@pranora/api';
import type { HomeType } from '@pranora/types';
import { DISTRICT_MAP } from '../../lib/districts';
import { formatAge } from './AdoptionCard';

interface AdoptionApplicationFormProps {
  listing: AdoptionListingRow;
  applicantId?: string;
  onSubmitApplication?: (payload: CreateApplicationPayload) => Promise<{ success: boolean; error?: string }>;
  onCancel?: () => void;
  onSuccess?: () => void;
}

const HOME_TYPES: { id: HomeType; bn: string; en: string }[] = [
  { id: 'own_flat', bn: 'নিজের ফ্ল্যাট (Own Flat)', en: 'Own Flat' },
  { id: 'rented_flat', bn: 'ভাড়া ফ্ল্যাট (Rented Flat)', en: 'Rented Flat' },
  { id: 'own_house', bn: 'নিজের বাড়ি (Own House)', en: 'Own House' },
  { id: 'rented_house', bn: 'ভাড়া বাড়ি (Rented House)', en: 'Rented House' },
  { id: 'other', bn: 'অন্যান্য (Other)', en: 'Other' },
];

export function AdoptionApplicationForm({
  listing,
  applicantId: _applicantId = 'current-user-id',
  onSubmitApplication,
  onCancel,
  onSuccess,
}: AdoptionApplicationFormProps) {
  const { isBangla } = useLocale();

  const [homeType, setHomeType] = useState<HomeType>('own_flat');
  const [hasOtherPets, setHasOtherPets] = useState(false);
  const [experience, setExperience] = useState('');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const title = isBangla
    ? listing.title_bn || listing.title_en || 'প্রাণী'
    : listing.title_en || listing.title_bn || 'Pet';

  const district = DISTRICT_MAP[listing.district_id]
    ? isBangla
      ? DISTRICT_MAP[listing.district_id]?.bn
      : DISTRICT_MAP[listing.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photo = listing.photos[0] || '/images/no-pet-photo.svg';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (reason.trim().length < 10) {
      setErrorMessage(
        isBangla
          ? 'দত্তক নেওয়ার কারণ কমপক্ষে ১০ অক্ষরে বিস্তারিত লিখুন।'
          : 'Please provide at least 10 characters explaining why you want to adopt.'
      );
      return;
    }

    const payload: CreateApplicationPayload = {
      listing_id: listing.id,
      home_type: homeType,
      has_other_pets: hasOtherPets,
      experience: experience.trim() || null,
      reason: reason.trim(),
    };

    setIsSubmitting(true);
    try {
      if (onSubmitApplication) {
        const res = await onSubmitApplication(payload);
        if (!res.success) {
          setErrorMessage(res.error || (isBangla ? 'আবেদন জমা দেওয়া সম্ভব হয়নি।' : 'Failed to submit application.'));
          return;
        }
      }

      setIsSubmitted(true);
      if (onSuccess) onSuccess();
    } catch {
      setErrorMessage(isBangla ? 'সার্ভারে সমস্যা হয়েছে।' : 'Server error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto bg-app-card border-stroke-subtle shadow-md space-y-4">
        <div className="w-16 h-16 bg-app-tinted text-accent rounded-full flex items-center justify-center text-3xl mx-auto">
          <Check className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-content-primary">
          {isBangla ? 'আবেদন সফলভাবে জমা হয়েছে!' : 'Application Submitted Successfully!'}
        </h2>
        <p className="text-sm text-content-secondary leading-relaxed">
          {isBangla
            ? `"${title}" এর জন্য আপনার দত্তক আবেদন লিস্টার বা আশ্রয়কেন্দ্রে পাঠানো হয়েছে। মানুষ দ্বারা পর্যালোচনার পর আপনি বিজ্ঞপ্তির মাধ্যমে ফলাফল জানতে পারবেন।`
            : `Your application for "${title}" has been sent to the guardian. You will receive an in-app and push notification upon human review.`}
        </p>

        <div className="p-3 bg-app-elevated rounded-xl text-xs text-content-secondary">
          <Handshake className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? '১০০% মানবিক পর্যালোচনা — কোনো এআই সিদ্ধান্ত নয়।' : '100% Human decision — never automated by AI.'}
        </div>

        <div className="pt-4 flex justify-center gap-3">
          {onCancel && (
            <Button variant="primary" onClick={onCancel}>
              {isBangla ? 'অন্যান্য প্রাণী দেখুন' : 'Browse More Listings'}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6">
      {/* 1. Target Pet Mini Card */}
      <Card className="p-4 bg-app-card border-stroke-subtle shadow-sm flex items-center gap-4">
        <img
          src={photo}
          alt={title}
          className="w-20 h-20 rounded-xl object-cover border border-stroke-subtle flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full font-semibold uppercase bg-app-tinted text-accent">
              {listing.species}
            </span>
            <span className="text-xs text-content-secondary">
              <MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {district}
            </span>
          </div>
          <h3 className="text-base font-bold text-content-primary truncate mt-1">
            {title}
          </h3>
          <p className="text-xs text-content-secondary mt-0.5">
            {formatAge(listing.age_months, isBangla)} · {listing.gender}
            {listing.is_vaccinated && ' · ' + (isBangla ? 'ভ্যাকসিনেটেড' : 'Vaccinated')}
          </p>
        </div>
      </Card>

      {/* 2. One-page Application Form */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {isBangla ? 'দত্তক আবেদন ফরম' : 'Adoption Application Form'}
          </h2>
          <p className="text-xs text-content-secondary mt-0.5">
            {isBangla
              ? 'প্রাণীর সুরক্ষার্থে আপনার পারিবারিক পরিবেশ ও প্রস্তুতি সম্পর্কে কিছু তথ্য দিন।'
              : 'Please share your home environment and preparation for the pet.'}
          </p>
        </div>

        {/* Home Type */}
        <div>
          <label className="block text-xs font-semibold text-content-primary mb-1.5">
            {isBangla ? '১. আপনার বাসার ধরন *' : '1. Your Home Environment *'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {HOME_TYPES.map((type) => {
              const isSelected = homeType === type.id;
              return (
                <label
                  key={type.id}
                  className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
                    isSelected
                      ? 'border-stroke-active bg-app-tinted text-accent'
                      : 'border-stroke-subtle bg-app-card text-content-primary hover:border-stroke-medium'
                  }`}
                >
                  <input
                    type="radio"
                    name="home_type"
                    value={type.id}
                    checked={isSelected}
                    onChange={() => setHomeType(type.id)}
                    className="text-accent focus:ring-stroke-focus"
                  />
                  <span>{isBangla ? type.bn : type.en}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Other Pets */}
        <div>
          <label className="flex items-center gap-2.5 cursor-pointer text-sm font-medium text-content-primary">
            <input
              type="checkbox"
              checked={hasOtherPets}
              onChange={(e) => setHasOtherPets(e.target.checked)}
              className="w-4 h-4 text-accent rounded"
            />
            <span>
              <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla
                ? 'বাসায় বর্তমানে অন্য কোনো পোষা প্রাণী আছে'
                : 'I currently have other pets in my household'}
            </span>
          </label>
        </div>

        {/* Previous Experience */}
        <div>
          <label htmlFor="adoption-application-form-1" className="block text-xs font-semibold text-content-primary mb-1">
            {isBangla
              ? '২. আগের পোষা প্রাণী পালনের অভিজ্ঞতা (ঐচ্ছিক)'
              : '2. Previous Pet Care Experience (Optional)'}
          </label>
          <textarea id="adoption-application-form-1"
            rows={2}
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            placeholder={
              isBangla
                ? 'যেমন: ছোটবেলা থেকেই বিড়াল লালন-পালনের অভিজ্ঞতা আছে...'
                : 'e.g. Raised rescued cats for 4 years, familiar with diet and vets...'
            }
            className="w-full px-3 py-2 text-sm rounded-lg border border-stroke-subtle bg-transparent text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
          />
        </div>

        {/* Reason for Adoption */}
        <div>
          <label htmlFor="adoption-application-form-2" className="block text-xs font-semibold text-content-primary mb-1">
            {isBangla
              ? '৩. কেন আপনি এই প্রাণীটিকে দত্তক নিতে চান? *'
              : '3. Why do you want to adopt this pet? *'}
          </label>
          <textarea id="adoption-application-form-2"
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              isBangla
                ? 'পরিবারের প্রস্তুতি, সময় দেওয়ার সুযোগ এবং প্রাণীর প্রতি আপনার ভালোবাসার পরিকল্পনা লিখুন (কমপক্ষে ১০ অক্ষর)...'
                : 'Describe your daily routine, family agreement, and love for this animal (minimum 10 characters)...'
            }
            className="w-full px-3 py-2 text-sm rounded-lg border border-stroke-subtle bg-transparent text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            required
          />
        </div>

        {/* Human Decision Guarantee Banner */}
        <div className="p-3 bg-warning-soft rounded-xl border border-warning-line text-xs text-warning flex items-start gap-2">
          <span className="text-lg"><ShieldCheck className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <div>
            <p className="font-semibold">
              {isBangla ? '১০০% মানবিক পর্যালোচনা নিশ্চিতকরণ' : '100% Human Review Guarantee'}
            </p>
            <p className="opacity-80 mt-0.5">
              {isBangla
                ? 'আপনার আবেদনটি সরাসরি উদ্ধারকারী বা আশ্রয়কেন্দ্র পরিচালক নিজে বিবেচনা করবেন। কোনো এআই সিদ্ধান্তের সাথে জড়িত নয়।'
                : 'Your application is reviewed directly by real caretakers. AI is never used to accept or reject.'}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-lg text-xs font-semibold bg-danger-soft text-danger border border-danger-line">
            {errorMessage}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          {onCancel && (
            <Button variant="ghost" type="button" onClick={onCancel} disabled={isSubmitting}>
              {isBangla ? 'বাতিল' : 'Cancel'}
            </Button>
          )}

          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? isBangla ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...'
              : isBangla ? 'আবেদন জমা দিন' : 'Submit Application'}
          </Button>
        </div>
      </Card>
    </form>
  );
}
