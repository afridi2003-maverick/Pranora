import React from 'react';
import { View, Text, TouchableOpacity } from '../../features/theme/primitives';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import {
  getMyFavoriteListingIds,
  getPublicAdoptionListings,
  reportAdoptionListing,
  toggleAdoptionFavorite,
  type AdoptionListingRow,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import {
  AdoptionListScreen,
  MOCK_ADOPTION_LISTINGS,
  MOCK_SAVED_LISTING_IDS,
} from '../../features/adoption';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

const LISTERS = ['shelter', 'adoption_lister', 'admin', 'superadmin'];

export default function AdoptionScreen() {
  const router = useRouter();
  const { t, isBangla } = useLocale();
  const { user, roles } = useSession();
  const { listingId } = useLocalSearchParams<{ listingId?: string }>();
  const canList = roles.some((r) => LISTERS.includes(r.role) && r.status === 'verified');

  const [{ listings, savedIds }, state] = useLiveData<{ listings: AdoptionListingRow[]; savedIds: string[] }>(
    async (client) => {
      const [listings, savedIds] = await Promise.all([
        getPublicAdoptionListings(client),
        getMyFavoriteListingIds(client, user!.id),
      ]);
      return { listings, savedIds };
    },
    {
      empty: { listings: [], savedIds: [] },
      sample: { listings: MOCK_ADOPTION_LISTINGS, savedIds: MOCK_SAVED_LISTING_IDS },
    }
  );

  const handleApply = (listing: AdoptionListingRow) => {
    // Navigate directly to the one-page application form (ADP-3)
    router.push(`/adoption/apply/${listing.id}`);
  };

  return (
    <View className="flex-1 bg-white">
      {/* Top Header Banner */}
      <View className="p-3.5 bg-green-50 border-b border-green-200">
        <View>
          <Text className="text-base font-bold text-green-900">
            {isBangla ? 'দত্তক পোর্টাল' : 'Adoption Portal'}
          </Text>
          <Text className="text-[11px] text-green-800 mt-0.5 leading-4">
            {isBangla
              ? 'প্রতিটি আবেদন মানুষ দ্বারা যাচাই করা হয়।'
              : 'Every application is reviewed by real caregivers.'}
          </Text>
        </View>

        <View className="flex-row flex-wrap" style={{ gap: 8, marginTop: 10 }}>
          <TouchableOpacity
            onPress={() => router.push('/adoption/saved')}
            className="bg-rose-100 px-3 py-3 rounded-lg border border-rose-300"
          >
            <Text className="text-rose-900 text-xs font-bold">
              ♥ {isBangla ? 'সেভ' : 'Saved'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/adoption/matches')}
            className="bg-amber-100 px-3 py-3 rounded-lg border border-amber-300"
          >
            <Text className="text-amber-900 text-xs font-bold">
              🎯 {isBangla ? 'ম্যাচ' : 'Match'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/adoption/applications')}
            className="bg-emerald-100 px-3 py-3 rounded-lg border border-emerald-300"
          >
            <Text className="text-emerald-900 text-xs font-bold">
              📋 {isBangla ? 'আবেদন' : 'Apps'}
            </Text>
          </TouchableOpacity>

          {canList && (
            <TouchableOpacity
              onPress={() => router.push('/adoption/mine' as never)}
              className="bg-emerald-100 px-3 py-3 rounded-lg border border-emerald-300"
            >
              <Text className="text-emerald-900 text-xs font-bold">{t('dash-consumer:links.listings')}</Text>
            </TouchableOpacity>
          )}

          {canList && (
            <TouchableOpacity
              onPress={() => router.push('/adoption/review')}
              className="bg-emerald-100 px-3 py-3 rounded-lg border border-emerald-300"
            >
              <Text className="text-emerald-900 text-xs font-bold">{t('adoption:review.open')}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push('/adoption/create')}
            className="bg-emerald-600 px-3 py-3 rounded-lg"
          >
            <Text className="text-white text-xs font-bold">
              + {isBangla ? 'তালিকা' : 'Create'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <LoadGate state={state}>
        <AdoptionListScreen
          listings={listings}
          savedIds={savedIds}
          openId={listingId}
          onToggleSave={(id) =>
            state.save(async (client) => {
              await toggleAdoptionFavorite(client, id);
            })
          }
          isRefreshing={state.refreshing}
          onRefresh={state.refresh}
          onApply={handleApply}
          onReport={async (report) => {
            const { error } = await state.save(async (client) => {
              await reportAdoptionListing(client, report);
            });
            return { success: !error, error };
          }}
        />
      </LoadGate>
    </View>
  );
}
