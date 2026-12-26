import React, { useState } from 'react';
import { Image } from 'react-native';
import { View, Text, ScrollView, TouchableOpacity, TextInput } from '../../features/theme/primitives';
import { useRouter } from 'expo-router';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { getAllMockClinics, listClinics, type ClinicFullDetail } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';

export default function MobileClinicsListScreen() {
  const router = useRouter();
  const { t, locale, isBangla } = useLocale();
  const [search, setSearch] = useState('');
  const [clinics, state] = useLiveData<ClinicFullDetail[]>(listClinics, {
    empty: [],
    sample: getAllMockClinics(),
  });

  const filtered = clinics.filter((c) => {
    const name = [c.provider.nameBn, c.provider.nameEn].join(' ');
    const address = [c.location.addressBn, c.location.addressEn].join(' ');
    return (
      name.toLowerCase().includes(search.toLowerCase()) ||
      address.toLowerCase().includes(search.toLowerCase())
    );
  });

  return (
    <View className="flex-1 bg-gray-50">
      <View className="bg-white p-4 border-b border-gray-100">
        <Text className="text-xl font-bold text-green-900 mb-1">
          🏥 {isBangla ? 'ক্লিনিক ও পশু হাসপাতাল' : 'Clinics & Vet Hospitals'}
        </Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={isBangla ? 'ক্লিনিকের নাম বা এলাকা খুঁজুন...' : 'Search clinic or area...'}
          className="mt-2 p-2.5 bg-gray-100 rounded-lg text-sm"
        />
      </View>

      <LoadGate state={state}>
      <ScrollView className="flex-1 p-3">
        {filtered.length === 0 && <AppStateView icon="clinic" title={t('common:states.noResults')} />}
        {filtered.map((clinic) => {
          const name = (isBangla ? clinic.provider.nameBn : clinic.provider.nameEn) || clinic.provider.nameEn;
          const fee = clinic.vets[0]?.consultationFee ?? clinic.services[0]?.price;
          const address = (isBangla ? clinic.location.addressBn : clinic.location.addressEn) || clinic.location.addressEn;
          const photo = clinic.location.photos[0] || 'https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?w=800';

          return (
            <TouchableOpacity
              key={clinic.location.id}
              onPress={() => router.push(`/clinics/${clinic.location.id}` as any)}
              className="bg-white rounded-xl overflow-hidden mb-3 border border-gray-100 shadow-sm"
              activeOpacity={0.8}
            >
              <Image source={{ uri: photo }} className="w-full h-32" resizeMode="cover" />
              <View className="p-3">
                <View className="flex-row items-center gap-1.5 mb-1">
                  <Text className="text-sm font-bold text-gray-900 flex-1 truncate">{name}</Text>
                  {clinic.provider.isGovernment && (
                    <Text className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                      {isBangla ? 'সরকারি' : 'Govt'}
                    </Text>
                  )}
                  {clinic.location.is24h && (
                    <Text className="text-[10px] bg-green-100 text-green-800 font-bold px-1.5 py-0.5 rounded">
                      {isBangla ? '২৪/৭' : '24/7'}
                    </Text>
                  )}
                </View>
                <Text className="text-xs text-gray-500 mb-2 truncate">📍 {address}</Text>
                <View className="flex-row justify-between items-center pt-2 border-t border-gray-50">
                  <Text className="text-xs text-amber-700 font-bold">
                    ★ {clinic.provider.ratingAvg.toFixed(1)} ({clinic.provider.ratingCount})
                  </Text>
                  {fee != null && (
                    <Text className="text-xs text-green-700 font-bold">
                      {isBangla ? 'পরামর্শ ফি: ' : 'Fee: '}
                      {formatCurrency(fee, locale)}
                    </Text>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      </LoadGate>
    </View>
  );
}
