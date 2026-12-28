'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import {
  Modal,
  Button,
  Syringe,
  Scissors,
  Landmark,
  Lock,
  PawPrint,
  Heart,
  Flag,
} from '@pranora/ui';
import type { AdoptionListingRow } from '@pranora/api';
import type { ListingReportReason } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { DISTRICT_MAP } from '../../lib/districts';
import { formatAge } from './AdoptionCard';
import { ReportListingModal } from './ReportListingModal';

export type AdoptionListingPreview = Omit<
  AdoptionListingRow,
  'pet_id' | 'posted_by' | 'shelter_id' | 'upazila_id' | 'updated_at'
> &
  Partial<Pick<AdoptionListingRow, 'pet_id' | 'posted_by' | 'shelter_id' | 'upazila_id' | 'updated_at'>>;

interface AdoptionDetailModalProps<T extends AdoptionListingPreview = AdoptionListingRow> {
  listing: T | null;
  isOpen: boolean;
  onClose: () => void;
  onApply?: (listing: T) => void;
  onSave?: (listingId: string) => void;
  isSaved?: boolean;
  onReport?: (payload: {
    listingId: string;
    reason: ListingReportReason;
    details?: string;
  }) => Promise<{ success: boolean; error?: string }>;
}

export function AdoptionDetailModal<T extends AdoptionListingPreview = AdoptionListingRow>({
  listing,
  isOpen,
  onClose,
  onApply,
  onSave,
  isSaved = false,
  onReport,
}: AdoptionDetailModalProps<T>) {
  const { t, isBangla } = useLocale();
  const { user } = useSession();
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [isReportOpen, setIsReportOpen] = useState(false);

  if (!listing) return null;

  const isOwn = Boolean(user && listing.posted_by === user.id);
  const canApply = listing.status === 'available' && !isOwn;

  const title = isBangla
    ? listing.title_bn || listing.title_en || 'প্রাণী'
    : listing.title_en || listing.title_bn || 'Animal';

  const description = isBangla
    ? listing.description_bn || listing.description_en
    : listing.description_en || listing.description_bn;

  const district = DISTRICT_MAP[listing.district_id]
    ? isBangla
      ? DISTRICT_MAP[listing.district_id]?.bn
      : DISTRICT_MAP[listing.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photos = listing.photos.length > 0
    ? listing.photos
    : ['/images/no-pet-photo.svg'];

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="space-y-5 max-w-lg">
        {/* Main Photo */}
        <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-app-elevated">
          <img
            src={photos[activePhotoIdx] || photos[0]}
            alt={title}
            className="w-full h-full object-cover"
          />

          <div className="absolute top-3 left-3 flex gap-2">
            {listing.status === 'available' ? (
              <span className="px-3 py-1 text-xs font-semibold rounded-full bg-green-600 text-white shadow-sm">
                {isBangla ? 'দত্তকের জন্য প্রস্তুত' : 'Ready for Adoption'}
              </span>
            ) : (
              <span className="px-3 py-1 text-xs font-semibold rounded-full bg-warning-solid text-white shadow-sm">
                {isBangla ? 'সংরক্ষিত' : 'Reserved'}
              </span>
            )}
          </div>
        </div>

        {/* Thumbnail selector if multiple photos */}
        {photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {photos.map((src, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActivePhotoIdx(idx)}
                className={`w-16 h-12 rounded-lg overflow-hidden border-2 transition-all flex-shrink-0 ${
                  activePhotoIdx === idx
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <img src={src} alt="Thumbnail" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Key Attributes Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-app-elevated border border-stroke-subtle text-xs">
          <div>
            <span className="text-content-secondary block">{isBangla ? 'প্রজাতি' : 'Species'}</span>
            <span className="font-bold text-content-primary capitalize">{t(`pets:species.${listing.species}`)}</span>
          </div>
          <div>
            <span className="text-content-secondary block">{isBangla ? 'বয়স' : 'Age'}</span>
            <span className="font-bold text-content-primary">{formatAge(listing.age_months, isBangla)}</span>
          </div>
          <div>
            <span className="text-content-secondary block">{isBangla ? 'লিঙ্গ' : 'Gender'}</span>
            <span className="font-bold text-content-primary">
              {listing.gender === 'male'
                ? isBangla ? 'পুরুষ ' : 'Male '
                : listing.gender === 'female'
                ? isBangla ? 'স্ত্রী ' : 'Female '
                : isBangla ? 'অজানা' : 'Unknown'}
            </span>
          </div>
          <div>
            <span className="text-content-secondary block">{isBangla ? 'এলাকা' : 'Area'}</span>
            <span className="font-bold text-content-primary">{district}</span>
          </div>
        </div>

        {/* Health Indicators */}
        <div className="flex flex-wrap gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              listing.is_vaccinated
                ? 'bg-app-tinted text-accent border-stroke-medium'
                : 'bg-app-elevated text-content-secondary border-stroke-subtle'
            }`}
          >
            <Syringe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'টিকা সম্পন্ন' : 'Vaccinated'}:{' '}
            {listing.is_vaccinated ? (isBangla ? 'হ্যাঁ' : 'Yes') : isBangla ? 'না / প্রক্রিয়াধীন' : 'Pending'}
          </span>

          <span
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              listing.is_neutered
                ? 'bg-app-tinted text-accent border-stroke-medium'
                : 'bg-app-elevated text-content-secondary border-stroke-subtle'
            }`}
          >
            <Scissors className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নির্বীজিত' : 'Neutered'}:{' '}
            {listing.is_neutered ? (isBangla ? 'হ্যাঁ' : 'Yes') : isBangla ? 'না' : 'No'}
          </span>

          {listing.shelter_id && (
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-app-elevated text-content-primary border border-stroke-medium">
              <Landmark className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'যাচাইকৃত শেল্টার তালিকা' : 'Verified Shelter Listing'}
            </span>
          )}
        </div>

        {/* Detailed Story / Description */}
        {description && (
          <div>
            <h4 className="text-sm font-semibold text-content-primary mb-1">
              {isBangla ? 'প্রাণীর বিবরণ ও স্বভাব' : 'About this Animal'}
            </h4>
            <p className="text-xs text-content-secondary leading-relaxed whitespace-pre-line">
              {description}
            </p>
          </div>
        )}

        {/* Safety & Location Disclaimer */}
        <div className="p-3 rounded-xl bg-app-elevated text-[11px] text-content-secondary leading-normal">
          <Lock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla
            ? 'সুরক্ষা নিশ্চিত করতে সঠিক বাসা বা উদ্ধারকারীর ব্যক্তিগত ঠিকানা জনসমক্ষে প্রকাশ করা হয় না। কেবল জেলা ও এলাকা উল্লেখ রয়েছে।'
            : 'For safety, exact residential addresses are not published publicly; only district and general area are shown.'}
        </div>

        {/* Action Button */}
        <div className="pt-2 border-t border-stroke-subtle flex flex-col gap-2">
          <div className="flex gap-2">
            {onApply && canApply && (
              <Button
                variant="primary"
                className="flex-1 py-3"
                onClick={() => onApply(listing)}
              >
                <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'দত্তকের আবেদন করুন' : 'Apply for Adoption'}
              </Button>
            )}
            {onSave && (
              <Button
                variant={isSaved ? 'danger' : 'secondary'}
                className="px-4 py-3"
                onClick={() => onSave(listing.id)}
              >
                {isSaved ? <Heart className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> : <Heart className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}{' '}
                {isSaved ? (isBangla ? 'সংরক্ষিত' : 'Saved') : isBangla ? 'সংরক্ষণ' : 'Save'}
              </Button>
            )}
          </div>
          <p className="text-[11px] text-center text-content-secondary">
            {isOwn
              ? t('adoption:listing.own')
              : !canApply
              ? t('adoption:listing.unavailable')
              : isBangla
              ? 'আবেদন করতে লগইন করতে হবে। সিদ্ধান্ত সবসময় মানুষ নেন।'
              : 'Requires logging in to submit application. Approvals are always decided by humans.'}
          </p>

          {/* Report Button */}
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setIsReportOpen(true)}
              className="text-xs text-content-secondary hover:text-danger transition-colors flex items-center gap-1.5"
            >
              <span><Flag className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
              <span>{isBangla ? 'বিজ্ঞাপনটি রিপোর্ট করুন' : 'Report this listing'}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>

    <ReportListingModal
      listing={listing}
      isOpen={isReportOpen}
      onClose={() => setIsReportOpen(false)}
      onReport={onReport}
    />
    </>
  );
}
