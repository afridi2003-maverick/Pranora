import React from 'react';
import { View, Text, TouchableOpacity } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import type { AdoptionListingRow } from '@pranora/api';
import { ListingPhoto, useListingText } from './common';

interface AdoptionCardProps {
  listing: AdoptionListingRow;
  onPress: (listing: AdoptionListingRow) => void;
  onSave?: (listingId: string) => void;
  isSaved?: boolean;
}

export function AdoptionCard({ listing, onPress, onSave, isSaved = false }: AdoptionCardProps) {
  const { isBangla } = useLocale();

  const text = useListingText();

  return (
    <TouchableOpacity
      onPress={() => onPress(listing)}
      className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-4 shadow-sm"
      activeOpacity={0.85}
    >
      {/* Photo */}
      <View className="relative w-full h-44 bg-gray-100">
        <ListingPhoto photos={listing.photos} style={{ width: '100%', height: '100%' }} />

        <View className="absolute top-2.5 left-2.5 flex-row gap-1.5">
          {listing.status === 'available' ? (
            <View className="px-2.5 py-1 rounded-full bg-green-600">
              <Text className="text-white text-[11px] font-bold">
                {isBangla ? 'দত্তক নিন' : 'Available'}
              </Text>
            </View>
          ) : (
            <View className="px-2.5 py-1 rounded-full bg-amber-500">
              <Text className="text-white text-[11px] font-bold">
                {isBangla ? 'সংরক্ষিত' : 'Reserved'}
              </Text>
            </View>
          )}

          {listing.shelter_id && (
            <View className="px-2 py-1 rounded-full bg-black/60">
              <Text className="text-white text-[10px] font-medium">
                🏛️ {isBangla ? 'শেল্টার' : 'Shelter'}
              </Text>
            </View>
          )}
        </View>

        {onSave && (
          <TouchableOpacity
            onPress={() => onSave(listing.id)}
            accessibilityRole="button"
            accessibilityLabel={isBangla ? 'সংরক্ষণ' : 'Save'}
            accessibilityState={{ selected: isSaved }}
            className={`absolute top-1 right-1 w-12 h-12 rounded-full items-center justify-center ${
              isSaved ? 'bg-rose-500' : 'bg-white/90'
            }`}
          >
            <Text style={{ fontSize: 16, color: isSaved ? '#ffffff' : '#374151' }}>
              {isSaved ? '♥' : '♡'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Details */}
      <View className="p-3.5">
        <View className="flex-row items-center justify-between mb-1">
          <Text className="text-xs font-semibold text-primary capitalize">
            {text.species(listing.species)}
          </Text>
          <Text className="text-xs text-gray-500">
            {listing.gender === 'male' ? '♂ ' : listing.gender === 'female' ? '♀ ' : ''}
            {text.age(listing.age_months)}
          </Text>
        </View>

        <Text className="text-base font-bold text-gray-900 mb-1" numberOfLines={1}>
          {text.title(listing)}
        </Text>

        <Text className="text-xs text-gray-500 mb-2.5">
          {text.district(listing.district_id)}
        </Text>

        {/* Badges */}
        <View className="flex-row flex-wrap gap-1.5">
          {listing.is_vaccinated && (
            <View className="px-2 py-0.5 rounded-md bg-green-50 border border-green-200">
              <Text className="text-[10px] font-semibold text-green-800">
                💉 {isBangla ? 'টিকা দেওয়া' : 'Vaccinated'}
              </Text>
            </View>
          )}
          {listing.is_neutered && (
            <View className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200">
              <Text className="text-[10px] font-semibold text-gray-700">
                ✂️ {isBangla ? 'নির্বীজিত' : 'Neutered'}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
