'use client';

import React, { useState } from 'react';
import { useLocale, formatDate, formatDateTime } from '@pranora/i18n';
import {
  Card,
  Button,
  MapPin,
  CheckCircle2,
  Bell,
  Hourglass,
  Cat,
  Meh,
  Siren,
  AlertTriangle,
  X,
} from '@pranora/ui';
import type { FollowupDetails } from '@pranora/api';
import { DISTRICT_MAP } from '../../lib/districts';

interface AdoptionFollowupCardProps {
  followups: FollowupDetails[];
  initialSelectedId?: string;
  onSubmitFollowup?: (
    followupId: string,
    payload: {
      wellbeing: 'good' | 'okay' | 'needs_help';
      note?: string | null;
      photos: string[];
    }
  ) => Promise<{ success: boolean; error?: string }>;
  onBack?: () => void;
}

export function AdoptionFollowupCard({
  followups: initialFollowups,
  initialSelectedId,
  onSubmitFollowup,
  onBack,
}: AdoptionFollowupCardProps) {
  const { isBangla, locale } = useLocale();
  const [followups, setFollowups] = useState<FollowupDetails[]>(initialFollowups);
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId || followups[0]?.followup.id || ''
  );

  // Form states
  const [wellbeing, setWellbeing] = useState<'good' | 'okay' | 'needs_help'>('good');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedItem = followups.find((f) => f.followup.id === selectedId) || followups[0];
  if (!selectedItem) {
    return (
      <Card className="p-8 text-center">
        <p className="text-content-secondary">
          {isBangla ? 'কোনো ফলো-আপ তথ্য পাওয়া যায়নি।' : 'No follow-up records found.'}
        </p>
      </Card>
    );
  }

  const { followup, listing } = selectedItem;
  const petName =
    selectedItem.petName ||
    (isBangla ? listing.title_bn || listing.title_en : listing.title_en || listing.title_bn) ||
    (isBangla ? 'প্রাণী' : 'Pet');
  const isAnswered = Boolean(followup.answered_at);
  const isDue = new Date(followup.due_on).getTime() <= Date.now();

  const district = DISTRICT_MAP[listing.district_id]
    ? isBangla
      ? DISTRICT_MAP[listing.district_id]?.bn
      : DISTRICT_MAP[listing.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photo = listing.photos?.[0] || '/images/no-pet-photo.svg';

  // Canvas on-device EXIF stripper
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const cleanDataUrl = canvas.toDataURL('image/jpeg', 0.85);
            setPhotos((prev) => (prev.length < 6 ? [...prev, cleanDataUrl] : prev));
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (onSubmitFollowup) {
        const res = await onSubmitFollowup(followup.id, {
          wellbeing,
          note: note.trim() || null,
          photos,
        });

        if (!res.success) {
          setErrorMessage(res.error || (isBangla ? 'জমা দেওয়া সম্ভব হয়নি।' : 'Failed to submit check-in.'));
          setIsSubmitting(false);
          return;
        }
      }

      const answeredIso = new Date().toISOString();
      setFollowups((prev) =>
        prev.map((item) =>
          item.followup.id === followup.id
            ? {
                ...item,
                followup: {
                  ...item.followup,
                  answered_at: answeredIso,
                  wellbeing,
                  note: note.trim() || null,
                  photos,
                },
              }
            : item
        )
      );

      setSuccessMessage(
        isBangla
          ? 'ধন্যবাদ! আপনার চেক-ইন সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Thank you! Your check-in report has been recorded.'
      );
    } catch {
      setErrorMessage(isBangla ? 'সার্ভারে সমস্যা হয়েছে।' : 'Server error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* 1. Pet Header Card */}
      <Card className="p-5 bg-app-card border-stroke-subtle shadow-sm flex items-center gap-4">
        <img
          src={photo}
          alt={petName}
          className="w-20 h-20 rounded-xl object-cover border border-stroke-subtle flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full font-semibold uppercase bg-app-tinted text-accent">
              {listing.species}
            </span>
            <span className="text-xs text-content-secondary"><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {district}</span>
          </div>
          <h2 className="text-lg font-bold text-content-primary truncate mt-1">
            {petName}
          </h2>
          <p className="text-xs text-content-secondary">
            {isBangla
              ? 'দত্তক পরবর্তী কল্যাণ যাচাই সূচি'
              : 'Post-Adoption Welfare Milestones'}
          </p>
        </div>
      </Card>

      {/* 2. Milestone Stepper (30, 90, 180 days) */}
      <Card className="p-5 bg-app-card border-stroke-subtle shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-content-primary">
          {isBangla ? 'ফলো-আপ সময়সীমা (Check-in Milestones)' : 'Check-in Milestones'}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {followups.map((item, idx) => {
            const f = item.followup;
            const isSelected = f.id === selectedId;
            const itemAnswered = Boolean(f.answered_at);
            const itemDue = new Date(f.due_on).getTime() <= Date.now();
            const milestoneLabel = idx === 0 ? '৩০ দিন' : idx === 1 ? '৯০ দিন' : '১৮০ দিন';
            const milestoneLabelEn = idx === 0 ? '30 Days' : idx === 1 ? '90 Days' : '180 Days';

            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSelectedId(f.id);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'ring-2 ring-stroke-focus border-stroke-active bg-app-tinted'
                    : 'border-stroke-subtle hover:bg-app-elevated'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-content-primary">
                    {isBangla ? milestoneLabel : milestoneLabelEn}
                  </span>
                  <span className="text-xs">
                    {itemAnswered ? <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : itemDue ? <Bell className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <Hourglass className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}
                  </span>
                </div>

                <div>
                  <p className="text-[11px] text-content-secondary">
                    {isBangla ? 'নির্ধারিত তারিখ:' : 'Due Date:'}
                  </p>
                  <p className="text-xs font-medium text-content-primary">
                    {formatDate(f.due_on, locale)}
                  </p>
                </div>

                <div className="pt-1">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      itemAnswered
                        ? 'bg-app-tinted text-accent'
                        : itemDue
                        ? 'bg-warning-soft text-warning animate-pulse'
                        : 'bg-app-elevated text-content-secondary'
                    }`}
                  >
                    {itemAnswered
                      ? isBangla ? 'সম্পন্ন' : 'Completed'
                      : itemDue
                      ? isBangla ? 'এখনই প্রয়োজন' : 'Due Now'
                      : isBangla ? 'আসন্ন' : 'Upcoming'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* 3. Followup Action or Review Card */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-6">
        {isAnswered ? (
          /* View Completed Check-in Details */
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stroke-subtle">
              <div>
                <h3 className="text-base font-bold text-content-primary">
                  {isBangla ? 'চেক-ইন বিবরণী' : 'Check-in Report'}
                </h3>
                <p className="text-xs text-content-secondary">
                  {isBangla ? 'জমা দেওয়ার তারিখ: ' : 'Submitted on: '}
                  {formatDateTime(followup.answered_at!, locale)}
                </p>
              </div>

              <span className="px-3 py-1 rounded-full text-xs font-bold bg-app-tinted text-accent">
                <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'যাচাই সম্পন্ন' : 'Verified'}
              </span>
            </div>

            {/* Wellbeing Result */}
            <div>
              <p className="text-xs text-content-secondary font-medium mb-1">
                {isBangla ? 'সার্বিক অবস্থা ও আচরণ:' : 'Overall Wellbeing:'}
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stroke-subtle bg-app-elevated text-sm font-semibold">
                <span>
                  {followup.wellbeing === 'good' ? <Cat className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : followup.wellbeing === 'okay' ? <Meh className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}
                </span>
                <span>
                  {followup.wellbeing === 'good'
                    ? isBangla ? 'খুব ভালো আছে / চঞ্চল ও সুস্থ' : 'Doing Great (Healthy & Happy)'
                    : followup.wellbeing === 'okay'
                    ? isBangla ? 'মোটামুটি চলছে / অভ্যস্ত হচ্ছে' : 'Doing Okay (Adjusting)'
                    : isBangla ? 'সহায়তা বা চিকিৎসা পরামর্শ প্রয়োজন' : 'Needs Assistance / Medical Help'}
                </span>
              </div>
            </div>

            {/* Note */}
            {followup.note && (
              <div>
                <p className="text-xs text-content-secondary font-medium mb-1">
                  {isBangla ? 'অভিভাবকের মন্তব্য:' : 'Guardian Note:'}
                </p>
                <p className="text-xs bg-app-elevated p-3 rounded-lg border border-stroke-subtle text-content-primary whitespace-pre-line">
                  {followup.note}
                </p>
              </div>
            )}

            {/* Photos */}
            {followup.photos && followup.photos.length > 0 && (
              <div>
                <p className="text-xs text-content-secondary font-medium mb-2">
                  {isBangla ? 'সংযুক্ত ছবিসমূহ:' : 'Attached Photos:'}
                </p>
                <div className="flex flex-wrap gap-3">
                  {followup.photos.map((url: string, i: number) => (
                    <img
                      key={i}
                      src={url}
                      alt="Followup photo"
                      className="w-24 h-24 object-cover rounded-lg border border-stroke-subtle"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : isDue ? (
          /* Check-in Form for Due Milestone */
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <h3 className="text-base font-bold text-content-primary">
                {isBangla ? 'পোষা প্রাণীর কল্যাণ চেক-ইন' : 'Pet Welfare Check-In'}
              </h3>
              <p className="text-xs text-content-secondary mt-0.5">
                {isBangla
                  ? 'আপনার নতুন সঙ্গী কেমন আছে তা জানিয়ে আশ্রয়কেন্দ্র ও পূর্ববর্তী অভিভাবককে আশ্বস্ত করুন।'
                  : 'Let the shelter and previous guardian know how your adopted pet is settling in.'}
              </p>
            </div>

            {/* Wellbeing Options */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-content-primary">
                {isBangla ? 'প্রাণীর বর্তমান সার্বিক অবস্থা:*' : 'How is the pet doing?*'}
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    value: 'good' as const,
                    icon: <Cat className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />,
                    titleBn: 'খুব ভালো আছে',
                    descBn: 'সুস্থ, চঞ্চল ও নিয়মিত খাওয়া-দাওয়া করছে',
                    titleEn: 'Doing Great',
                    descEn: 'Healthy, playful, eating well',
                  },
                  {
                    value: 'okay' as const,
                    icon: <Meh className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />,
                    titleBn: 'মোটামুটি চলছে',
                    descBn: 'নতুন পরিবেশে ধীরে ধীরে খাপ খাইয়ে নিচ্ছে',
                    titleEn: 'Doing Okay',
                    descEn: 'Adjusting gradually to new home',
                  },
                  {
                    value: 'needs_help' as const,
                    icon: <Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />,
                    titleBn: 'সহায়তা প্রয়োজন',
                    descBn: 'খাদ্যাভ্যাস বা আচরণে সমস্যা / ভেট পরামর্শ চাই',
                    titleEn: 'Needs Help',
                    descEn: 'Behavior or health concerns / needs vet',
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setWellbeing(opt.value)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      wellbeing === opt.value
                        ? 'ring-2 ring-stroke-focus border-stroke-active bg-app-tinted'
                        : 'border-stroke-subtle hover:bg-app-elevated'
                    }`}
                  >
                    <div className="text-2xl mb-1">{opt.icon}</div>
                    <p className="text-xs font-bold text-content-primary">
                      {isBangla ? opt.titleBn : opt.titleEn}
                    </p>
                    <p className="text-[11px] text-content-secondary mt-0.5">
                      {isBangla ? opt.descBn : opt.descEn}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Emergency alert if needs_help */}
            {wellbeing === 'needs_help' && (
              <div className="p-3 bg-warning-soft border border-warning-line rounded-xl text-warning text-xs space-y-1">
                <p className="font-bold">
                  <AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'পরামর্শ ও সেবা নির্দেশিকা:' : 'Care & Support Notice:'}
                </p>
                <p>
                  {isBangla
                    ? 'প্রাণীর অসুস্থতা বা জরুরি প্রয়োজনে প্রাণোরা নিকটস্থ ভেটেরিনারি ম্যাপ (/map) ব্যবহার করুন অথবা আশ্রয়কেন্দ্রের সাথে সরাসরি যোগাযোগ করুন।'
                    : 'For health issues or veterinary care, use Pranora Nearest Vet Map (/map) or contact the shelter directly.'}
                </p>
              </div>
            )}

            {/* Note Textarea */}
            <div className="space-y-1.5">
              <label htmlFor="adoption-followup-card-1" className="block text-xs font-bold text-content-primary">
                {isBangla ? 'বিস্তারিত মন্তব্য ও আপডেট (ঐচ্ছিক):' : 'Notes & Updates (Optional):'}
              </label>
              <textarea id="adoption-followup-card-1"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder={
                  isBangla
                    ? 'প্রাণীর খাদ্যাভ্যাস, ওজন বৃদ্ধি, খেলাধুলা বা পরিবারের সাথে মেশার অভিজ্ঞতা লিখুন...'
                    : 'Describe diet, weight, habits, or how they are bonding with your family...'
                }
                className="w-full text-xs p-3 rounded-lg border border-stroke-subtle bg-app-card text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus resize-none"
              />
            </div>

            {/* Photos upload with on-device EXIF Stripping */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-content-primary">
                {isBangla ? 'সাম্প্রতিক ছবি আপলোড করুন (EXIF ডাটা অপসারিত):' : 'Upload Recent Photos (EXIF Stripped):'}
              </label>

              <div className="flex flex-wrap gap-3">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative w-20 h-20 rounded-lg overflow-hidden border border-stroke-subtle group">
                    <img src={src} alt="Pet photo" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      aria-label={isBangla ? 'ছবি সরান' : 'Remove photo'}
                      className="absolute top-1 right-1 w-5 h-5 bg-emergency-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold"
                    >
                      <X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />
                    </button>
                  </div>
                ))}

                {photos.length < 6 && (
                  <label className="w-20 h-20 rounded-lg border-2 border-dashed border-stroke-subtle hover:border-stroke-active cursor-pointer flex flex-col items-center justify-center text-content-secondary hover:text-accent transition-colors">
                    <span className="text-xl">+</span>
                    <span className="text-[10px] mt-0.5">{isBangla ? 'ছবি যোগ' : 'Add'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                  </label>
                )}
              </div>
              <p className="text-[10px] text-content-secondary">
                {isBangla
                  ? 'নিরাপত্তার জন্য ডিভাইসের ভেতরেই ছবির জিপিএস ও মেটাডাটা অপসারণ করা হয়।'
                  : 'Location coordinates and device metadata are stripped on-device before uploading.'}
              </p>
            </div>

            {errorMessage && (
              <div className="p-3 bg-danger-soft text-danger rounded-lg text-xs font-semibold">
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div className="p-3 bg-app-tinted text-accent rounded-lg text-xs font-semibold">
                {successMessage}
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5 font-bold"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? isBangla ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...'
                : isBangla ? 'চেক-ইন জমা দিন (Submit Check-in)' : 'Submit Check-in'}
            </Button>
          </form>
        ) : (
          /* Future / Scheduled Milestone */
          <div className="text-center py-8 space-y-3">
            <span className="text-3xl"><Hourglass className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <h4 className="text-sm font-bold text-content-primary">
              {isBangla ? 'এই চেক-ইনের সময় এখনো হয়নি' : 'Milestone Not Yet Due'}
            </h4>
            <p className="text-xs text-content-secondary max-w-md mx-auto">
              {isBangla
                ? `এই চেক-ইনটি আগামী ${formatDate(followup.due_on, locale)} তারিখে উন্মুক্ত হবে। সময় হলে আপনাকে নোটিফিকেশনের মাধ্যমে মনে করিয়ে দেওয়া হবে।`
                : `This check-in is scheduled for ${formatDate(followup.due_on, locale)}. You will receive a notification reminder when it is due.`}
            </p>
          </div>
        )}

        {/* Back navigation */}
        {onBack && (
          <div className="pt-2 border-t border-stroke-subtle flex justify-end">
            <Button variant="ghost" size="sm" onClick={onBack}>
              {isBangla ? 'ফিরে যান' : 'Back'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
