'use client';

import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Input, Button, PawPrint, Dog, Cat, Bird, Rabbit, Sparkles, X, Heart } from '@pranora/ui';
import type { SpeciesType, PetGender } from '@pranora/types';
import type { AgeGroup } from '../../lib/ageGroup';
import { districtOptions } from '../../lib/districts';

export interface FilterState {
  species?: SpeciesType;
  districtId?: number;
  ageGroup?: AgeGroup;
  gender?: PetGender;
  search?: string;
  savedOnly?: boolean;
}

interface AdoptionFiltersProps {
  filters: FilterState;
  onChange: (updated: FilterState) => void;
  onReset: () => void;
  totalCount: number;
  savedCount?: number;
}

const SPECIES_OPTIONS: { id: SpeciesType | 'all'; bn: string; en: string; icon: React.ReactNode }[] = [
  { id: 'all', bn: 'সকল প্রাণী', en: 'All Species', icon: <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  { id: 'dog', bn: 'কুকুর', en: 'Dogs', icon: <Dog className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  { id: 'cat', bn: 'বিড়াল', en: 'Cats', icon: <Cat className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  { id: 'bird', bn: 'পাখি', en: 'Birds', icon: <Bird className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  { id: 'rabbit', bn: 'খরগোশ', en: 'Rabbits', icon: <Rabbit className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
  { id: 'other', bn: 'অন্যান্য', en: 'Other', icon: <Sparkles className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> },
];

const AGE_OPTIONS = [
  { id: 'all', bn: 'সকল বয়স', en: 'All Ages' },
  { id: 'baby', bn: 'ছানা (<৬ মাস)', en: 'Baby (<6 mo)' },
  { id: 'young', bn: 'তরুণ (৬-২৪ মাস)', en: 'Young (6-24 mo)' },
  { id: 'adult', bn: 'প্রাপ্তবয়স্ক (২+ বছর)', en: 'Adult (2+ yrs)' },
];

export function AdoptionFilters({
  filters,
  onChange,
  onReset,
  totalCount,
  savedCount,
}: AdoptionFiltersProps) {
  const { isBangla } = useLocale();

  const handleSpeciesClick = (speciesId: SpeciesType | 'all') => {
    onChange({
      ...filters,
      species: speciesId === 'all' ? undefined : speciesId,
    });
  };

  const hasActiveFilters = Boolean(
    filters.species ||
      filters.districtId ||
      (filters.ageGroup && filters.ageGroup !== 'all') ||
      filters.gender ||
      filters.search
  );

  return (
    <div className="space-y-4 mb-6">
      {/* Top Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Input
            placeholder={
              isBangla
                ? 'নাম, স্বভাব বা বৈশিষ্ট্য দিয়ে খুঁজুন...'
                : 'Search by name, personality, or trait...'
            }
            aria-label={
              isBangla
                ? 'নাম, স্বভাব বা বৈশিষ্ট্য দিয়ে খুঁজুন...'
                : 'Search by name, personality, or trait...'
            }
            value={filters.search || ''}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            className="w-full"
          />
        </div>

        {/* Dropdowns row */}
        <div className="flex flex-wrap items-center gap-2">
          {/* District Selector */}
          <select aria-label={isBangla ? 'জেলা' : 'District'}
            value={filters.districtId || ''}
            onChange={(e) =>
              onChange({
                ...filters,
                districtId: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className="px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
          >
            <option value="">{isBangla ? 'সকল জেলা' : 'All Districts'}</option>
            {districtOptions(isBangla).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Age Group Selector */}
          <select aria-label={isBangla ? 'বয়স' : 'Age'}
            value={filters.ageGroup || 'all'}
            onChange={(e) =>
              onChange({
                ...filters,
                ageGroup: e.target.value as FilterState['ageGroup'],
              })
            }
            className="px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
          >
            {AGE_OPTIONS.map((a) => (
              <option key={a.id} value={a.id}>
                {isBangla ? a.bn : a.en}
              </option>
            ))}
          </select>

          {/* Gender Selector */}
          <select aria-label={isBangla ? 'লিঙ্গ' : 'Gender'}
            value={filters.gender || ''}
            onChange={(e) =>
              onChange({
                ...filters,
                gender: e.target.value ? (e.target.value as PetGender) : undefined,
              })
            }
            className="px-3 py-2 border border-stroke-subtle rounded-lg bg-app-card text-content-primary text-sm"
          >
            <option value="">{isBangla ? 'সকল লিঙ্গ' : 'All Genders'}</option>
            <option value="male">{isBangla ? 'পুরুষ ' : 'Male '}</option>
            <option value="female">{isBangla ? 'স্ত্রী ' : 'Female '}</option>
          </select>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={onReset}>
              <X className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'রিসেট' : 'Reset'}
            </Button>
          )}
        </div>
      </div>

      {/* Species & Saved Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {/* Saved Only Filter Pill */}
        <button
          type="button"
          onClick={() => onChange({ ...filters, savedOnly: !filters.savedOnly })}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
            filters.savedOnly
              ? 'bg-emergency-600 text-white border-emergency-600 shadow-sm'
              : 'bg-app-card border-stroke-subtle text-content-primary hover:bg-app-elevated'
          }`}
        >
          <span><Heart className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /></span>
          <span>{isBangla ? 'সংরক্ষিত' : 'Saved'}</span>
          {savedCount !== undefined && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                filters.savedOnly ? 'bg-white/20 text-white' : 'bg-app-elevated text-content-primary'
              }`}
            >
              {formatNumber(savedCount, isBangla ? 'bn' : 'en')}
            </span>
          )}
        </button>

        {SPECIES_OPTIONS.map((s) => {
          const isSelected =
            (s.id === 'all' && !filters.species) || filters.species === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSpeciesClick(s.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
                isSelected
                  ? 'bg-green-600 text-white border-primary shadow-sm'
                  : 'bg-app-card border-stroke-subtle text-content-primary hover:bg-app-elevated'
              }`}
            >
              <span>{s.icon}</span>
              <span>{isBangla ? s.bn : s.en}</span>
            </button>
          );
        })}
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-content-secondary pt-1">
        <span>
          {isBangla
            ? `মোট ${formatNumber(totalCount, 'bn')} টি প্রাণী দত্তকের জন্য প্রস্তুত`
            : `${totalCount} animals ready for adoption`}
        </span>
      </div>
    </div>
  );
}
