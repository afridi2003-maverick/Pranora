'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import {
  getMyFavoriteListingIds,
  getPublicAdoptionListings,
  toggleAdoptionFavorite,
  reportAdoptionListing,
  type AdoptionListingRow,
} from '@pranora/api';
import type { ListingReportReason } from '@pranora/validation';
import { AdoptionCard } from './AdoptionCard';
import { AdoptionFilters, type FilterState } from './AdoptionFilters';
import { AdoptionDetailModal } from './AdoptionDetailModal';
import { MOCK_ADOPTION_LISTINGS, MOCK_SAVED_LISTING_IDS } from './mockData';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { PawPrint } from '@pranora/ui';
import { LoadGate } from '../../components/LoadGate';
import { isInAgeGroup } from '../../lib/ageGroup';

interface AdoptionListProps {
  onApply?: (listing: AdoptionListingRow) => void;
  /** Opens this one first, for links that point at one animal. */
  openId?: string | null;
}

export function AdoptionList({
  onApply,
  openId,
}: AdoptionListProps) {
  const { t, isBangla } = useLocale();
  const { supabase, user, isLive, needsSignIn } = useSession();

  const [listings, , loadState] = useLiveData<AdoptionListingRow[]>(
    (client) => getPublicAdoptionListings(client),
    { empty: [], sample: MOCK_ADOPTION_LISTINGS, requireAuth: false }
  );
  const [filters, setFilters] = useState<FilterState>({});
  const [selectedListing, setSelectedListing] = useState<AdoptionListingRow | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [savedIds, setSavedIds] = useLiveData<Set<string>>(
    async (client) => new Set(user ? await getMyFavoriteListingIds(client, user.id) : []),
    { empty: new Set(), sample: () => new Set(MOCK_SAVED_LISTING_IDS), requireAuth: false }
  );
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!openId || loadState.status !== 'ready') return;
    const listing = listings.find((item) => item.id === openId);
    if (listing) {
      setSelectedListing(listing);
      setIsDetailOpen(true);
    } else {
      setActionError(t('adoption:listing.closed'));
    }
  }, [openId, loadState.status, listings, t]);

  const handleToggleSave = async (id: string) => {
    if (needsSignIn) {
      setActionError(t('common:signInNotice.message'));
      return;
    }
    setActionError(null);
    try {
      if (isLive) await toggleAdoptionFavorite(supabase, id);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    } catch {
      setActionError(t('common:load.actionFailed'));
    }
  };

  const handleOpenDetail = (listing: AdoptionListingRow) => {
    setSelectedListing(listing);
    setIsDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setIsDetailOpen(false);
  };

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      // 1. Species Filter
      if (filters.species && item.species !== filters.species) {
        return false;
      }

      // 2. District Filter
      if (filters.districtId && item.district_id !== filters.districtId) {
        return false;
      }

      // 3. Gender Filter
      if (filters.gender && item.gender !== filters.gender) {
        return false;
      }

      // 4. Age Group Filter
      if (!isInAgeGroup(item.age_months, filters.ageGroup ?? 'all')) return false;

      // 5. Keyword Search Filter
      if (filters.search && filters.search.trim()) {
        const query = filters.search.toLowerCase().trim();
        const tBn = (item.title_bn || '').toLowerCase();
        const tEn = (item.title_en || '').toLowerCase();
        const dBn = (item.description_bn || '').toLowerCase();
        const dEn = (item.description_en || '').toLowerCase();
        if (
          !tBn.includes(query) &&
          !tEn.includes(query) &&
          !dBn.includes(query) &&
          !dEn.includes(query)
        ) {
          return false;
        }
      }

      // 6. Saved Only Filter (ADP-7)
      if (filters.savedOnly && !savedIds.has(item.id)) {
        return false;
      }

      return true;
    });
  }, [listings, filters, savedIds]);

  return (
    <div>
      <AdoptionFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters({})}
        totalCount={filteredListings.length}
        savedCount={savedIds.size}
      />

      {actionError && (
        <p role="alert" className="mb-4 p-3 rounded-lg border border-danger-line bg-danger-soft text-danger text-sm">
          {actionError}
        </p>
      )}

      <LoadGate state={loadState}>
      {filteredListings.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredListings.map((listing) => (
            <AdoptionCard
              key={listing.id}
              listing={listing}
              onSelect={handleOpenDetail}
              onSave={handleToggleSave}
              isSaved={savedIds.has(listing.id)}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 px-4 rounded-2xl border border-dashed border-stroke-subtle bg-app-card">
          <span className="text-4xl block mb-2"><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <h3 className="text-base font-semibold text-content-primary mb-1">
            {isBangla ? 'কোনো প্রাণী খুঁজে পাওয়া যায়নি' : 'No animals match your filters'}
          </h3>
          <p className="text-xs text-content-secondary mb-4 max-w-sm mx-auto">
            {isBangla
              ? 'অন্য জেলা বা ফিল্টার পরিবর্তন করে পুনরায় চেষ্টা করুন।'
              : 'Try adjusting your district, species, or age preferences.'}
          </p>
          <button
            type="button"
            onClick={() => setFilters({})}
            className="text-xs font-semibold text-primary hover:underline"
          >
            {isBangla ? 'সব ফিল্টার সাফ করুন' : 'Clear all filters'}
          </button>
        </div>
      )}

      </LoadGate>

      {/* Detail Modal */}
      <AdoptionDetailModal
        listing={selectedListing}
        isOpen={isDetailOpen}
        onClose={handleCloseDetail}
        onApply={onApply}
        onSave={handleToggleSave}
        isSaved={selectedListing ? savedIds.has(selectedListing.id) : false}
        onReport={async (payload: {
          listingId: string;
          reason: ListingReportReason;
          details?: string;
        }) => {
          if (needsSignIn) return { success: false, error: t('common:signInNotice.message') };
          try {
            if (isLive) await reportAdoptionListing(supabase, payload);
            return { success: true };
          } catch {
            return { success: false, error: t('common:load.actionFailed') };
          }
        }}
      />
    </div>
  );
}
