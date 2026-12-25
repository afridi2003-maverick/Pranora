'use client';

import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  Card,
  Button,
  Landmark,
  Heart,
  Dog,
  Cat,
  PawPrint,
  Mars,
  Venus,
  MapPin,
  Syringe,
  Scissors,
} from '@pranora/ui';
import type { AdoptionListingRow } from '@pranora/api';
import { DISTRICT_MAP } from '../../lib/districts';

interface AdoptionCardProps {
  listing: AdoptionListingRow;
  onSelect: (listing: AdoptionListingRow) => void;
  onSave?: (listingId: string) => void;
  isSaved?: boolean;
}

export function formatAge(months: number | null, isBangla: boolean): string {
  if (months === null || months === undefined) return isBangla ? 'বয়স অজানা' : 'Age unknown';
  if (months < 12) {
    return isBangla ? `${formatNumber(months, 'bn')} মাস` : `${months} mo`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (rem === 0) {
    return isBangla ? `${formatNumber(years, 'bn')} বছর` : `${years} yr`;
  }
  return isBangla ? `${formatNumber(years, 'bn')} বছর ${formatNumber(rem, 'bn')} মাস` : `${years}y ${rem}m`;
}

export function AdoptionCard({ listing, onSelect, onSave, isSaved = false }: AdoptionCardProps) {
  const { t, isBangla } = useLocale();

  const title = isBangla
    ? listing.title_bn || listing.title_en || 'প্রাণী'
    : listing.title_en || listing.title_bn || 'Animal';

  const district = DISTRICT_MAP[listing.district_id]
    ? isBangla
      ? DISTRICT_MAP[listing.district_id]?.bn
      : DISTRICT_MAP[listing.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photo = listing.photos[0] || '/images/no-pet-photo.svg';

  return (
    <Card className="overflow-hidden flex flex-col h-full bg-app-card border-stroke-subtle hover:shadow-md transition-shadow group">
      {/* Photo Container */}
      <div className="relative aspect-[4/3] w-full bg-app-elevated overflow-hidden">
        <img
          src={photo}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Status Chip */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {listing.status === 'available' ? (
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-green-600 text-white shadow-sm">
              {isBangla ? 'দত্তকের জন্য প্রস্তুত' : 'Available'}
            </span>
          ) : (
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-warning-solid text-white shadow-sm">
              {isBangla ? 'সংরক্ষিত' : 'Reserved'}
            </span>
          )}

          {listing.shelter_id && (
            <span className="px-2 py-1 text-[11px] font-medium rounded-full bg-black/60 text-white backdrop-blur-sm">
              <Landmark className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'শেল্টার' : 'Shelter'}
            </span>
          )}
        </div>

        {/* Save Bookmark Button */}
        {onSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSave(listing.id);
            }}
            className={`absolute top-2 right-2 w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
              isSaved
                ? 'bg-emergency-600 text-white'
                : 'bg-app-card/90 text-content-primary hover:bg-app-card'
            }`}
            title={isBangla ? 'সেভ করুন' : 'Save'}
            aria-label={isBangla ? 'সেভ করুন' : 'Save'}
            aria-pressed={isSaved}
          >
            {isSaved ? <Heart className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> : <Heart className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}
          </button>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Header Row: Species & Age */}
          <div className="flex items-center justify-between text-xs text-content-secondary mb-1">
            <span className="font-semibold text-primary capitalize flex items-center gap-1">
              {listing.species === 'dog' ? <Dog className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : listing.species === 'cat' ? <Cat className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}{' '}
              {t(`pets:species.${listing.species}`)}
            </span>
            <span>
              {listing.gender === 'male' ? <Mars className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : listing.gender === 'female' ? <Venus className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : ''}
              {formatAge(listing.age_months, isBangla)}
            </span>
          </div>

          {/* Title */}
          <h3 className="font-bold text-base text-content-primary line-clamp-1 mb-2 group-hover:text-primary transition-colors">
            {title}
          </h3>

          {/* Location */}
          <p className="text-xs text-content-secondary flex items-center gap-1 mb-3">
            <span><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span> {district}
          </p>

          {/* Medical Badges */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {listing.is_vaccinated && (
              <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-app-tinted text-accent border border-stroke-medium">
                <Syringe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'টিকা দেওয়া' : 'Vaccinated'}
              </span>
            )}
            {listing.is_neutered && (
              <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-app-elevated text-content-primary border border-stroke-subtle">
                <Scissors className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'নির্বীজিত' : 'Neutered'}
              </span>
            )}
          </div>
        </div>

        {/* Action Button */}
        <Button
          variant="secondary"
          size="sm"
          className="w-full mt-2"
          onClick={() => onSelect(listing)}
        >
          {isBangla ? 'বিস্তারিত দেখুন' : 'View Details'}
        </Button>
      </div>
    </Card>
  );
}
