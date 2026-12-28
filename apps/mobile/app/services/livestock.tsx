import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
} from '../../features/theme/primitives';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { DLS_LIVESTOCK_VACCINES, validateLivestockMedication } from '@pranora/api';

export default function MobileLivestockScreen() {
  const router = useRouter();
  const { t, isBangla } = useLocale();

  // Drug Safety Checker (BVC Compliance)
  const [drugCheckInput, setDrugCheckInput] = useState('');
  const [drugWarning, setDrugWarning] = useState<string | null>(null);

  const handleCheckDrug = (val: string) => {
    setDrugCheckInput(val);
    if (!val.trim()) {
      setDrugWarning(null);
      return;
    }
    const check = validateLivestockMedication(val);
    if (!check.isSafe) {
      setDrugWarning(check.warning || null);
    } else {
      setDrugWarning(null);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="flex-row items-center mb-2">
          <Text className="text-3xl mr-2">🐄</Text>
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-lg font-bold text-gray-900">
                {isBangla ? 'গবাদি পশুর চিকিৎসা ও খামারি সেবা' : 'Livestock & Farm Vets'}
              </Text>
              <View className="bg-emerald-100 px-2 py-0.5 rounded-full">
                <Text className="text-[10px] font-bold text-emerald-800">LIV-1</Text>
              </View>
            </View>
            <Text className="text-xs text-gray-500">
              {isBangla
                ? 'উপজেলা প্রাণিসম্পদ হাসপাতাল (DLS), কৃত্রিম প্রজনন ও ভ্রাম্যমাণ ভেট'
                : 'DLS Upazila Hospitals, subsidized vaccines & emergency mobile units'}
            </Text>
          </View>
        </View>

        {/* DLS Vaccine Guide */}
        <View className="bg-white rounded-xl p-4 border border-emerald-100 shadow-sm mb-4">
          <View className="flex-row justify-between items-center mb-2">
            <Text className="text-xs font-bold text-gray-800 flex-row items-center">
              💉 {isBangla ? 'সরকারি ভর্তুকির টিকা সূচি (DLS)' : 'Subsidized Livestock Vaccines'}
            </Text>
            <View className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              <Text className="text-[10px] font-bold text-emerald-800">
                {isBangla ? 'সরকারি মূল্য ৳১০–৳৩০' : 'Govt Rate ৳10–৳30'}
              </Text>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
            {DLS_LIVESTOCK_VACCINES.map((v) => (
              <View
                key={v.id}
                className="bg-emerald-50/50 border border-emerald-100 rounded-lg p-2.5 mr-2"
                style={{ width: 180 }}
              >
                <View className="flex-row justify-between items-start mb-1">
                  <Text className="text-xs font-bold text-gray-900 flex-1 mr-1" numberOfLines={1}>
                    {isBangla ? v.nameBn : v.nameEn}
                  </Text>
                  <Text className="text-[10px] font-bold text-emerald-800 bg-white px-1 py-0.5 rounded">
                    ৳{v.subsidizedPrice}
                  </Text>
                </View>
                <Text className="text-[10px] text-gray-600 mb-0.5" numberOfLines={1}>
                  🐾 {isBangla ? v.targetSpeciesBn : v.targetSpeciesEn}
                </Text>
                <Text className="text-[9px] text-gray-500" numberOfLines={1}>
                  🗓️ {isBangla ? v.seasonBn : v.seasonEn}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* BVC Drug Safety Checker */}
        <View className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 mb-4">
          <View className="flex-row items-center mb-1">
            <Text className="mr-1">⚠️</Text>
            <Text className="text-xs font-bold text-amber-900">
              {isBangla
                ? 'ঔষধ নিরাপত্তা সতর্কতা (BVC ও পরিবেশ নীতিমালা)'
                : 'Livestock Drug Safety Checker (BVC)'}
            </Text>
          </View>
          <Text className="text-[10px] text-amber-800 mb-2">
            {isBangla
              ? 'ডাইক্লোফেনাক ও কিটোপ্রোফেন গবাদি পশুর জন্য নিষিদ্ধ। নিরাপদ বিকল্প (Meloxicam, Tolfenamic acid) ব্যবহার করুন।'
              : 'Diclofenac & Ketoprofen are banned in Bangladesh. Check safe alternatives:'}
          </Text>

          <TextInput
            value={drugCheckInput}
            onChangeText={handleCheckDrug}
            placeholder={isBangla ? 'ঔষধের নাম লিখুন (যেমন: Diclofenac...)' : 'Type drug name to verify...'}
            placeholderTextColor="#9CA3AF"
            className="bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs text-gray-800 mb-1"
          />

          {drugWarning ? (
            <View className="bg-red-50 border border-red-200 rounded p-2 mt-1">
              <Text className="text-[11px] font-bold text-red-700">🚫 {drugWarning}</Text>
            </View>
          ) : drugCheckInput.trim().length > 2 ? (
            <View className="bg-emerald-50 border border-emerald-200 rounded p-2 mt-1">
              <Text className="text-[11px] font-bold text-emerald-700">
                ✅ {isBangla ? 'DLS নির্দেশিকা অনুযায়ী নিরাপদ।' : 'Safe for livestock under DLS guidelines.'}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm mb-6">
          <Text className="text-sm font-bold text-gray-900 mb-1">{t('services:livestockVet.findTitle')}</Text>
          <Text className="text-xs text-gray-600 mb-3">{t('services:livestockVet.findText')}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.push('/clinics' as never)}
            className="min-h-[48px] rounded-xl items-center justify-center bg-emerald-700"
          >
            <Text className="text-white font-bold text-sm">{t('services:livestockVet.findAction')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
