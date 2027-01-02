'use client';

import React, { useState, useMemo } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Input, Button } from '@pranora/ui';
import type { LostFoundBoardItem } from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { CloseNoticeModal } from './CloseNoticeModal';
import { LostFoundCard } from './LostFoundCard';
import { EmptyState } from '../../components/dashboard';
import { SelectField } from '../provider/SelectField';
import { ReportSightingModal } from './ReportSightingModal';

interface LostFoundBoardProps {
  /** Takes a notice down. Left out for people who may not. */
  onRemove?: (reportId: string) => Promise<void>;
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
  onRemove,
}: LostFoundBoardProps) {
  const { t, isBangla, locale } = useLocale();

  const [items, setItems] = useState<LostFoundBoardItem[]>(initialItems);
  const [kindFilter, setKindFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState<LostFoundBoardItem | null>(null);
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
      {/* One row on a computer; on a phone the two lists share a row above the search */}
      <div className="grid grid-cols-2 items-end gap-3 rounded-2xl border border-stroke-subtle bg-app-card p-4 lg:grid-cols-[1fr_1fr_2fr_auto]">
        <SelectField
          label={isBangla ? 'রিপোর্টের ধরন' : 'Report type'}
          options={[
            { value: 'all', label: isBangla ? 'সকল রিপোর্ট' : 'All reports' },
            { value: 'lost', label: isBangla ? 'হারানো প্রাণী' : 'Lost' },
            { value: 'found', label: isBangla ? 'পাওয়া গেছে' : 'Found' },
          ]}
          value={kindFilter}
          onChange={setKindFilter}
        />
        <SelectField
          label={isBangla ? 'প্রাণী' : 'Species'}
          options={SPECIES_OPTIONS.map((sp) => ({ value: sp.id, label: isBangla ? sp.bn : sp.en }))}
          value={speciesFilter}
          onChange={setSpeciesFilter}
        />
        <div className="col-span-2 lg:col-span-1">
          <Input
            label={isBangla ? 'এলাকা বা বিবরণ দিয়ে খুঁজুন' : 'Search by area or description'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <p role="status" className="col-span-2 text-sm text-content-secondary lg:col-span-1 lg:flex lg:min-h-[48px] lg:items-center lg:gap-1">
          {isBangla ? 'মোট ফলাফল: ' : 'Showing: '}
          <span className="font-bold text-content-primary">
            {formatNumber(filteredItems.length, locale)}
          </span>
        </p>
      </div>

      {/* Grid of Cards */}
      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => (
            <LostFoundCard
              key={item.id}
              item={item}
              onOpenSightingModal={handleOpenSighting}
              onRemove={onRemove && setRemoving}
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

      {removing && onRemove && (
        <CloseNoticeModal
          title={t('rescue:lost.removeTitle')}
          text={t('rescue:lost.removeText')}
          action={t('rescue:lost.remove')}
          onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            await onRemove(removing.id);
            setItems((rows) => rows.filter((row) => row.id !== removing.id));
            setRemoving(null);
          }}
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
