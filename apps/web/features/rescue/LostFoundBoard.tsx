'use client';

import React, { useState, useMemo } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Input, Button } from '@pranora/ui';
import type { LostFoundBoardItem } from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { LostFoundCard } from './LostFoundCard';
import { EmptyState, FilterTabs } from '../../components/dashboard';
import { ReportSightingModal } from './ReportSightingModal';

interface LostFoundBoardProps {
  initialItems: LostFoundBoardItem[];
  onSubmitSighting: (params: {
    reportId: string;
    message: string;
    locationText?: string;
    contactPhone?: string;
  }) => Promise<{ success: boolean; error?: string }>;
}

export function LostFoundBoard({
  initialItems,
  onSubmitSighting,
}: LostFoundBoardProps) {
  const { isBangla, locale } = useLocale();

  const [items] = useState<LostFoundBoardItem[]>(initialItems);
  const [kindFilter, setKindFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<LostFoundBoardItem | null>(null);
  const [isSightingModalOpen, setIsSightingModalOpen] = useState(false);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (speciesFilter !== 'all' && item.species !== speciesFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesArea = item.area_text?.toLowerCase().includes(q);
        const matchesDesc = item.description?.toLowerCase().includes(q);
        if (!matchesArea && !matchesDesc) return false;
      }
      return true;
    });
  }, [items, kindFilter, speciesFilter, search]);

  const handleOpenSighting = (item: LostFoundBoardItem) => {
    setSelectedItem(item);
    setIsSightingModalOpen(true);
  };

  const SPECIES_OPTIONS: { id: SpeciesType | 'all'; bn: string; en: string }[] = [
    { id: 'all', bn: 'সকল প্রাণী', en: 'All' },
    { id: 'dog', bn: 'কুকুর', en: 'Dogs' },
    { id: 'cat', bn: 'বিড়াল', en: 'Cats' },
    { id: 'rabbit', bn: 'খরগোশ', en: 'Rabbits' },
    { id: 'bird', bn: 'পাখি', en: 'Birds' },
    { id: 'cow', bn: 'গরু', en: 'Cows' },
    { id: 'goat', bn: 'ছাগল', en: 'Goats' },
    { id: 'poultry', bn: 'হাঁস-মুরগি', en: 'Poultry' },
    { id: 'other', bn: 'অন্যান্য', en: 'Other' },
  ];

  return (
    <div className="space-y-6">
      {/* Controls & Filter Bar */}
      <div className="bg-app-card border border-stroke-subtle p-4 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            label={isBangla ? 'রিপোর্টের ধরন' : 'Report type'}
            options={[
              {
                value: 'all',
                label: `${isBangla ? 'সকল রিপোর্ট' : 'All Reports'} (${formatNumber(items.length, locale)})`,
              },
              { value: 'lost', label: isBangla ? 'হারানো প্রাণী' : 'Lost' },
              { value: 'found', label: isBangla ? 'পাওয়া গেছে' : 'Found' },
            ]}
            value={kindFilter}
            onChange={setKindFilter}
          />
          <p className="text-sm text-content-secondary">
            {isBangla ? 'মোট ফলাফল: ' : 'Showing: '}
            <span className="font-bold text-content-primary">
              {formatNumber(filteredItems.length, locale)}
            </span>
          </p>
        </div>

        {/* Species & Search */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterTabs
            label={isBangla ? 'প্রাণী' : 'Species'}
            options={SPECIES_OPTIONS.map((sp) => ({
              value: sp.id,
              label: isBangla ? sp.bn : sp.en,
            }))}
            value={speciesFilter}
            onChange={setSpeciesFilter}
          />

          <div className="w-full sm:w-64">
            <Input
              aria-label={isBangla ? 'এলাকা বা বিবরণ দিয়ে খুঁজুন' : 'Search by area or description'}
              placeholder={isBangla ? 'এলাকা বা বিবরণ দিয়ে খুঁজুন...' : 'Search by area or description...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Grid of Cards */}
      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => (
            <LostFoundCard
              key={item.id}
              item={item}
              onOpenSightingModal={handleOpenSighting}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={isBangla ? 'কোনো রিপোর্ট পাওয়া যায়নি' : 'No Reports Found'}
          text={
            isBangla
              ? 'এই ফিল্টারে কোনো হারানো বা পাওয়া প্রাণীর তথ্য এখন নেই।'
              : 'No matching lost or found animal reports found for the selected filters.'
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setKindFilter('all');
                setSpeciesFilter('all');
                setSearch('');
              }}
            >
              {isBangla ? 'সব ফিল্টার সাফ করুন' : 'Clear Filters'}
            </Button>
          }
        />
      )}

      {/* Sighting Modal */}
      <ReportSightingModal
        item={selectedItem}
        isOpen={isSightingModalOpen}
        onClose={() => setIsSightingModalOpen(false)}
        onSubmitSighting={onSubmitSighting}
      />
    </div>
  );
}
