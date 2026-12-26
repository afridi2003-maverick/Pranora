import React, { useState } from 'react';
import { Modal } from 'react-native';
import { View, Text, ScrollView, TouchableOpacity } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import type { AdoptionListingRow } from '@pranora/api';
import type { ListingReportReason } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { ListingPhoto, useListingText } from './common';
import { ReportListingModal } from './ReportListingModal';

interface AdoptionDetailModalProps {
  listing: AdoptionListingRow | null;
  visible: boolean;
  onClose: () => void;
  onApply?: (listing: AdoptionListingRow) => void;
  onSave?: (listingId: string) => void;
  isSaved?: boolean;
  onReport?: (payload: {
    listingId: string;
    reason: ListingReportReason;
    details?: string;
  }) => Promise<{ success: boolean; error?: string }>;
}

export function AdoptionDetailModal({
  listing,
  visible,
  onClose,
  onApply,
  onSave,
  isSaved = false,
  onReport,
}: AdoptionDetailModalProps) {
  const { t, isBangla } = useLocale();
  const { user } = useSession();
  const text = useListingText();
  const [isReportOpen, setIsReportOpen] = useState(false);

  if (!listing) return null;

  const isOwn = listing.posted_by === user?.id;
  const canApply = listing.status === 'available' && !isOwn;
  const description = isBangla
    ? listing.description_bn || listing.description_en
    : listing.description_en || listing.description_bn;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-white">
        {/* Header Bar */}
        <View className="flex-row items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
          <Text className="text-base font-bold text-gray-900 flex-1 mr-2" numberOfLines={1}>
            {text.title(listing)}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common:actions.close')}
            className="w-12 h-12 rounded-full bg-gray-200 items-center justify-center"
          >
            <Text className="text-gray-700 font-bold text-sm">✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView className="flex-1 p-4" showsVerticalScrollIndicator={false}>
          {/* Photo */}
          <View className="relative w-full h-56 rounded-2xl overflow-hidden bg-gray-100 mb-4">
            <ListingPhoto photos={listing.photos} style={{ width: '100%', height: '100%' }} />
            <View className="absolute top-3 left-3 flex-row gap-2">
              {listing.status === 'available' ? (
                <View className="px-3 py-1 rounded-full bg-green-600">
                  <Text className="text-white text-xs font-bold">
                    {isBangla ? 'দত্তকের জন্য প্রস্তুত' : 'Available'}
                  </Text>
                </View>
              ) : (
                <View className="px-3 py-1 rounded-full bg-amber-500">
                  <Text className="text-white text-xs font-bold">
                    {isBangla ? 'সংরক্ষিত' : 'Reserved'}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Quick Info Grid */}
          <View className="flex-row flex-wrap p-3 rounded-xl bg-gray-50 border border-gray-200 mb-4">
            <View className="w-1/2 mb-2">
              <Text className="text-[11px] text-gray-500">{isBangla ? 'প্রজাতি' : 'Species'}</Text>
              <Text className="text-xs font-bold text-gray-900 capitalize">{text.species(listing.species)}</Text>
            </View>
            <View className="w-1/2 mb-2">
              <Text className="text-[11px] text-gray-500">{isBangla ? 'বয়স' : 'Age'}</Text>
              <Text className="text-xs font-bold text-gray-900">{text.age(listing.age_months)}</Text>
            </View>
            <View className="w-1/2">
              <Text className="text-[11px] text-gray-500">{isBangla ? 'লিঙ্গ' : 'Gender'}</Text>
              <Text className="text-xs font-bold text-gray-900">
                {text.gender(listing.gender)}
              </Text>
            </View>
            <View className="w-1/2">
              <Text className="text-[11px] text-gray-500">{isBangla ? 'এলাকা' : 'Area'}</Text>
              <Text className="text-xs font-bold text-gray-900">{text.district(listing.district_id)}</Text>
            </View>
          </View>

          {/* Health Badges */}
          <View className="flex-row flex-wrap gap-2 mb-4">
            <View className="px-3 py-1 rounded-full bg-green-50 border border-green-200">
              <Text className="text-xs font-semibold text-green-800">
                💉 {isBangla ? 'টিকা' : 'Vaccine'}: {listing.is_vaccinated ? (isBangla ? 'হ্যাঁ' : 'Yes') : (isBangla ? 'না' : 'No')}
              </Text>
            </View>
            <View className="px-3 py-1 rounded-full bg-gray-100 border border-gray-200">
              <Text className="text-xs font-semibold text-gray-700">
                ✂️ {isBangla ? 'নির্বীজিত' : 'Neutered'}: {listing.is_neutered ? (isBangla ? 'হ্যাঁ' : 'Yes') : (isBangla ? 'না' : 'No')}
              </Text>
            </View>
            {listing.shelter_id && (
              <View className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200">
                <Text className="text-xs font-semibold text-blue-800">
                  🏛️ {isBangla ? 'যাচাইকৃত শেল্টার' : 'Verified Shelter'}
                </Text>
              </View>
            )}
          </View>

          {/* Description */}
          {!!description && (
            <View className="mb-5">
              <Text className="text-sm font-bold text-gray-900 mb-1">
                {isBangla ? 'বিবরণ ও স্বভাব' : 'About this Animal'}
              </Text>
              <Text className="text-xs text-gray-700 leading-5">
                {description}
              </Text>
            </View>
          )}

          {/* Privacy Note */}
          <View className="p-3 rounded-xl bg-gray-50 border border-gray-200 mb-6">
            <Text className="text-[11px] text-gray-500 leading-4">
              🔒 {isBangla
                ? 'প্রাণী ও উদ্ধারকারীর সুরক্ষার্থে সুনির্দিষ্ট বাড়ির ঠিকানা দেখানো হয় না। এলাকা ও জেলা উল্লেখ করা হয়েছে।'
                : 'Exact address is withheld for privacy and animal welfare.'}
            </Text>
          </View>

          {/* Action Button */}
          <View className="flex-row gap-2 mb-2">
            {onApply && canApply && (
              <TouchableOpacity
                onPress={() => onApply(listing)}
                className="flex-1 py-3.5 rounded-xl bg-primary items-center"
                activeOpacity={0.8}
              >
                <Text className="text-white font-bold text-sm">
                  🐾 {isBangla ? 'দত্তকের আবেদন করুন' : 'Apply for Adoption'}
                </Text>
              </TouchableOpacity>
            )}
            {onSave && (
              <TouchableOpacity
                onPress={() => onSave(listing.id)}
                className={`px-4 py-3.5 rounded-xl items-center justify-center border ${
                  isSaved ? 'bg-rose-50 border-rose-300' : 'bg-gray-100 border-gray-300'
                }`}
                activeOpacity={0.8}
              >
                <Text className={`font-bold text-sm ${isSaved ? 'text-rose-600' : 'text-gray-700'}`}>
                  {isSaved ? '♥ ' + (isBangla ? 'সংরক্ষিত' : 'Saved') : '♡ ' + (isBangla ? 'সংরক্ষণ' : 'Save')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <Text className="text-[11px] text-gray-400 text-center mb-6">
            {t(isOwn ? 'adoption:listing.own' : canApply ? 'adoption:listing.humanDecides' : 'adoption:listing.unavailable')}
          </Text>

          {/* Report Button */}
          {onReport && !isOwn && (
          <TouchableOpacity
            onPress={() => setIsReportOpen(true)}
            className="items-center justify-center flex-row gap-1.5 py-2 mb-6"
            activeOpacity={0.7}
          >
            <Text className="text-xs text-rose-500 font-medium">
              🚩 {isBangla ? 'বিজ্ঞাপনটি রিপোর্ট করুন' : 'Report this listing'}
            </Text>
          </TouchableOpacity>
          )}
        </ScrollView>
      </View>
    <ReportListingModal
      listing={listing}
      visible={isReportOpen}
      onClose={() => setIsReportOpen(false)}
      onReport={onReport}
    />
    </Modal>
  );
}
