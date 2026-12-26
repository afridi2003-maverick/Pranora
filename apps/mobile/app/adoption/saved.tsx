import React, { useState } from 'react';
import { Alert } from 'react-native';
import { View, Text, TouchableOpacity, ScrollView } from '../../features/theme/primitives';
import { useRouter } from 'expo-router';
import { formatNumber, useLocale } from '@pranora/i18n';
import {
  AdoptionCard,
  AdoptionDetailModal,
  MOCK_ADOPTION_LISTINGS,
  MOCK_SAVED_LISTING_IDS,
} from '../../features/adoption';
import { getMySavedListings, toggleAdoptionFavorite, type AdoptionListingRow } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

export default function SavedAdoptionListingsScreen() {
  const router = useRouter();
  const { isBangla, locale } = useLocale();
  const { user } = useSession();

  const [savedListings, state] = useLiveData<AdoptionListingRow[]>(
    (client) => getMySavedListings(client, user!.id),
    { empty: [], sample: MOCK_ADOPTION_LISTINGS.filter((l) => MOCK_SAVED_LISTING_IDS.includes(l.id)) }
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedListing = savedListings.find((l) => l.id === selectedId) ?? null;

  const handleToggleSave = async (id: string) => {
    const { error } = await state.save(async (client) => {
      await toggleAdoptionFavorite(client, id);
    });
    if (error) Alert.alert(error);
  };

  const handleApply = (listing: AdoptionListingRow) => {
    setSelectedId(null);
    router.push({
      pathname: '/adoption/apply/[id]',
      params: { id: listing.id },
    });
  };

  if (state.status !== 'ready') return <LoadGate state={state}>{null}</LoadGate>;

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {savedListings.length > 0 ? (
          <View>
            <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
              {isBangla
                ? `সংরক্ষিত প্রাণী: ${formatNumber(savedListings.length, locale)} টি`
                : `${savedListings.length} saved pets`}
            </Text>

            {savedListings.map((listing) => (
              <AdoptionCard
                key={listing.id}
                listing={listing}
                onPress={(item) => setSelectedId(item.id)}
                onSave={handleToggleSave}
                isSaved={true}
              />
            ))}
          </View>
        ) : (
          <View
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 64,
              paddingHorizontal: 16,
              borderWidth: 1,
              borderColor: '#e5e7eb',
              borderStyle: 'dashed',
              borderRadius: 16,
              backgroundColor: '#f9fafb',
              marginTop: 20,
            }}
          >
            <Text style={{ fontSize: 40, marginBottom: 8 }}>♥</Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 4 }}>
              {isBangla ? 'কোনো প্রাণী সংরক্ষিত নেই' : 'No saved pets'}
            </Text>
            <Text style={{ fontSize: 12, color: '#6b7280', textAlign: 'center', marginBottom: 16 }}>
              {isBangla
                ? 'পাবলিক তালিকায় প্রাণীর কার্ডে হার্ট (♥) চেপে সংরক্ষণ করুন।'
                : 'Tap the heart icon on any pet card to save it.'}
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/adoption')}
              style={{
                backgroundColor: '#059669',
                paddingVertical: 10,
                paddingHorizontal: 16,
                borderRadius: 8,
              }}
            >
              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>
                🐾 {isBangla ? 'দত্তক তালিকা দেখুন' : 'Browse Listings'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Detail Modal */}
      <AdoptionDetailModal
        listing={selectedListing}
        visible={selectedListing !== null}
        onClose={() => setSelectedId(null)}
        onApply={handleApply}
        onSave={handleToggleSave}
        isSaved
      />
    </View>
  );
}
