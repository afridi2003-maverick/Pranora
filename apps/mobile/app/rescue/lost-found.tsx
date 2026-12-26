import React from 'react';
import { View, Text, TouchableOpacity } from '../../features/theme/primitives';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { getLostFoundBoard, submitLostFoundSighting, type LostFoundBoardItem } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import {
  LostFoundBoard,
  MOCK_LOST_FOUND_ITEMS,
} from '../../features/rescue';

export default function LostFoundBoardScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();

  const [items, state] = useLiveData<LostFoundBoardItem[]>((client) => getLostFoundBoard(client), {
    empty: [],
    sample: MOCK_LOST_FOUND_ITEMS,
  });

  const handleSighting = async (sighting: Parameters<typeof submitLostFoundSighting>[1]) => {
    const { error } = await state.save(async (client) => {
      await submitLostFoundSighting(client, sighting);
    });
    return { success: !error, error };
  };

  return (
    <View className="flex-1 bg-white">
      {/* Header */}
      <View className="p-4 border-b border-gray-100 bg-gray-50 flex-row items-center justify-between">
        <View className="flex-1 mr-2">
          <Text className="text-lg font-bold text-gray-900">
            📢 {isBangla ? 'হারানো ও প্রাপ্ত প্রাণী' : 'Lost & Found Board'}
          </Text>
          <Text className="text-xs text-gray-500 mt-0.5" numberOfLines={1}>
            {isBangla ? '~১ কিমি গোপনীয়তা গ্রিড • ফোন গোপন' : '~1 km privacy grid • phone hidden'}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => router.push('/rescue/report')}
          className="px-4 py-3.5 rounded-lg bg-primary"
        >
          <Text className="text-xs font-bold text-white">
            ➕ {isBangla ? 'রিপোর্ট' : 'Report'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Board */}
      <LoadGate state={state}>
        <LostFoundBoard items={items} onSubmitSighting={handleSighting} />
      </LoadGate>
    </View>
  );
}
