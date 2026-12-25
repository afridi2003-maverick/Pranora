'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Target, Settings, PawPrint } from '@pranora/ui';
import type { AdoptionMatch, AdopterPreference } from '@pranora/validation';
import { SmartMatchCard } from './SmartMatchCard';
import { AdopterPreferenceModal } from './AdopterPreferenceModal';
import { AdoptionDetailModal, type AdoptionListingPreview } from './AdoptionDetailModal';

interface SmartMatchListProps {
  initialMatches: AdoptionMatch[];
  currentPreferences: AdopterPreference | null;
  onSavePreferences: (prefs: AdopterPreference) => Promise<void>;
  onApplyAdoption?: (listing: AdoptionListingPreview) => void;
}

export function SmartMatchList({
  initialMatches,
  currentPreferences,
  onSavePreferences,
  onApplyAdoption,
}: SmartMatchListProps) {
  const { isBangla } = useLocale();
  const matches = initialMatches;
  const [isPrefModalOpen, setIsPrefModalOpen] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<AdoptionMatch | null>(null);

  // Convert match to AdoptionListingPreview for detail modal without placeholder UUIDs
  const selectedListing: AdoptionListingPreview | null = selectedMatch
    ? {
        id: selectedMatch.listing_id,
        species: selectedMatch.species as AdoptionListingPreview['species'],
        age_months: selectedMatch.age_months,
        gender: selectedMatch.gender as AdoptionListingPreview['gender'],
        title_bn: selectedMatch.title_bn,
        title_en: selectedMatch.title_en,
        description_bn: selectedMatch.description_bn,
        description_en: selectedMatch.description_en,
        photos: selectedMatch.photos,
        is_vaccinated: selectedMatch.is_vaccinated,
        is_neutered: selectedMatch.is_neutered,
        district_id: selectedMatch.district_id,
        status: selectedMatch.status as AdoptionListingPreview['status'],
        created_at: selectedMatch.created_at,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Top Banner / Pref CTA */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-primary/10 border border-stroke-medium rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-content-primary flex items-center gap-2">
            <span><Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'আপনার জন্য সেরা ম্যাচ' : 'Best Matches for You'}</span>
          </h2>
          <p className="text-xs text-content-secondary mt-0.5">
            {isBangla
              ? 'আপনার বাসস্থান, জেলা ও পছন্দের ভিত্তিতে কৃত্রিম বুদ্ধিমত্তা চালিত ম্যাচিং স্কোর।'
              : 'AI-assisted compatibility scoring based on your housing, district, and lifestyle preferences.'}
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIsPrefModalOpen(true)}
          className="gap-1.5 shrink-0"
        >
          <span><Settings className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <span>{isBangla ? 'পছন্দ পরিবর্তন করুন' : 'Edit Preferences'}</span>
        </Button>
      </div>

      {/* Grid of matches */}
      {matches.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-stroke-subtle rounded-2xl p-8 space-y-3">
          <span className="text-4xl"><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <h3 className="font-bold text-base text-content-primary">
            {isBangla ? 'কোনো ম্যাচ পাওয়া যায়নি' : 'No compatible matches found'}
          </h3>
          <p className="text-xs text-content-secondary max-w-sm mx-auto">
            {isBangla
              ? 'আপনার পছন্দের মানদণ্ড পরিবর্তন করে পুনরায় চেষ্টা করুন।'
              : 'Try broadening your preferences to see more pets available for adoption.'}
          </p>
          <Button variant="primary" size="sm" onClick={() => setIsPrefModalOpen(true)}>
            {isBangla ? 'পছন্দ আপডেট করুন' : 'Update Preferences'}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {matches.map((match) => (
            <SmartMatchCard
              key={match.listing_id}
              match={match}
              onSelect={(m) => setSelectedMatch(m)}
            />
          ))}
        </div>
      )}

      {/* Preference Edit Modal */}
      <AdopterPreferenceModal
        isOpen={isPrefModalOpen}
        onClose={() => setIsPrefModalOpen(false)}
        currentPreferences={currentPreferences}
        onSave={onSavePreferences}
      />

      {/* Detail Modal */}
      {selectedListing && (
        <AdoptionDetailModal
          isOpen={!!selectedListing}
          listing={selectedListing}
          onClose={() => setSelectedMatch(null)}
          onApply={onApplyAdoption}
        />
      )}
    </div>
  );
}
