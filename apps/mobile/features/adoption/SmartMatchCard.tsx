import React from 'react';
import { View, Text, TouchableOpacity } from '../theme/primitives';
import { formatNumber, useLocale } from '@pranora/i18n';
import type { AdoptionMatch } from '@pranora/validation';
import { ListingPhoto, useListingText } from './common';

interface SmartMatchCardProps {
  match: AdoptionMatch;
  /** Without saved preferences every animal gets the same score, so there is nothing to show. */
  showScore: boolean;
  onPress: (match: AdoptionMatch) => void;
}

export function SmartMatchCard({ match, showScore, onPress }: SmartMatchCardProps) {
  const { isBangla, locale } = useLocale();
  const text = useListingText();

  const scoreBadgeBg =
    match.score >= 85 ? 'bg-emerald-600' : match.score >= 70 ? 'bg-amber-600' : 'bg-blue-600';

  return (
    <TouchableOpacity
      onPress={() => onPress(match)}
      className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-4 shadow-sm"
      activeOpacity={0.85}
    >
      {/* Photo */}
      <View className="relative h-48 w-full bg-gray-100">
        <ListingPhoto photos={match.photos} style={{ width: '100%', height: '100%' }} />

        {/* Score Badge */}
        {showScore && (
        <View className="absolute top-3 left-3">
          <View className={`px-2.5 py-1 rounded-full ${scoreBadgeBg}`}>
            <Text className="text-white text-xs font-bold">
              {isBangla ? `${formatNumber(match.score, locale)}% মিল` : `${match.score}% Match`}
            </Text>
          </View>
        </View>
        )}

        {/* Species & Gender */}
        <View className="absolute bottom-3 left-3 flex-row gap-1">
          <View className="bg-black/60 px-2 py-0.5 rounded-md">
            <Text className="text-white text-[11px] font-medium">
              {text.species(match.species)}
            </Text>
          </View>
          <View className="bg-black/60 px-2 py-0.5 rounded-md">
            <Text className="text-white text-[11px] font-medium">
              {text.gender(match.gender)}
            </Text>
          </View>
        </View>
      </View>

      {/* Body */}
      <View className="p-3.5">
        <Text className="font-bold text-base text-gray-900 mb-1" numberOfLines={1}>
          {text.title(match)}
        </Text>

        <View className="flex-row items-center gap-2 mb-2">
          <Text className="text-xs text-gray-500">{text.district(match.district_id)}</Text>
          <Text className="text-xs text-gray-300">•</Text>
          <Text className="text-xs text-gray-500">{text.age(match.age_months)}</Text>
        </View>

        {/* Health tags */}
        <View className="flex-row flex-wrap gap-1 mt-1">
          {match.is_vaccinated && (
            <View className="bg-emerald-50 px-2 py-0.5 rounded">
              <Text className="text-emerald-700 text-[11px] font-medium">
                💉 {isBangla ? 'ভ্যাকসিনেটেড' : 'Vaccinated'}
              </Text>
            </View>
          )}
          {match.is_neutered && (
            <View className="bg-blue-50 px-2 py-0.5 rounded">
              <Text className="text-blue-700 text-[11px] font-medium">
                ✂️ {isBangla ? 'নিউটার্ড' : 'Neutered'}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
