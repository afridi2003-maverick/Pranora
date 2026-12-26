import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from '../../features/theme/primitives';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { AnimalReportForm } from '../../features/rescue';
import { createAnimalReport, type CreateReportPayload } from '@pranora/api';
import { useMyPets } from '../../hooks/useMyPets';
import { useSession } from '../../hooks/useSession';
import { isPhotoError, photosToSend } from '../../lib/photos';

export default function RescueReportScreen() {
  const router = useRouter();
  const { t, isBangla } = useLocale();
  const { user, roles } = useSession();
  const isRescuer = roles.some((r) => r.role === 'rescuer' && r.status === 'verified');
  // Loading the pets may fail; the report can still be sent
  const { pets, petsState } = useMyPets();
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (payload: CreateReportPayload): Promise<{ error?: string }> => {
    if (!user) return { error: t('rescue:report.signIn') };
    setIsSubmitting(true);
    let reportId: string | null = null;
    let problem = 'rescue:report.failed';
    await petsState.save(
      async (client) => {
        const photos = photosToSend(payload.photos);
        reportId = (await createAnimalReport(client, user.id, { ...payload, photos })).id;
      },
      (cause) => {
        if (isPhotoError(cause)) problem = 'common:photo.notSent';
        return problem;
      }
    );
    setIsSubmitting(false);
    // Never claim a report was sent when nobody received it
    if (!reportId) return { error: t(problem) };
    setSubmittedReportId(reportId);
    return {};
  };

  return (
    <View className="flex-1 bg-white">
      {/* Emergency Header Warning */}
      <View className="bg-red-50 p-3 border-b border-red-200 flex-row items-center gap-2">
        <Text className="text-xl">🚨</Text>
        <Text className="text-xs text-red-900 flex-1 leading-4">
          {isBangla
            ? 'জরুরি জীবনহানির ঝুঁকিতে জাতীয় হেল্পলাইন ৯৯৯ অথবা নিকটস্থ ভেট হাসপাতালে সরাসরি কল করুন।'
            : 'For extreme life threats, call 999 or your local vet hospital immediately.'}
        </Text>
      </View>

      <View className="flex-row gap-2 px-4 pt-3">
        <TouchableOpacity
          onPress={() => router.push('/rescue/status' as never)}
          className="flex-1 py-3.5 rounded-xl border border-gray-300 items-center"
        >
          <Text className="text-sm font-semibold text-gray-800">{t('rescue:myReports.title')}</Text>
        </TouchableOpacity>
        {isRescuer && (
          <TouchableOpacity
            onPress={() => router.push('/rescue/assignments' as never)}
            className="flex-1 py-3.5 rounded-xl border border-gray-300 items-center"
          >
            <Text className="text-sm font-semibold text-gray-800">{t('dash-work:rescuer.casesPage.title')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {submittedReportId ? (
        <ScrollView className="flex-1 p-6" contentContainerStyle={{ alignItems: 'center', justifyContent: 'center' }}>
          <View className="w-16 h-16 rounded-full bg-green-100 items-center justify-center mb-4">
            <Text className="text-3xl text-green-700">✓</Text>
          </View>
          <Text className="text-2xl font-bold text-green-800 text-center mb-2">
            {isBangla ? 'রিপোর্টটি সফলভাবে জমা হয়েছে' : 'Report Submitted'}
          </Text>
          <Text className="text-sm text-gray-600 text-center mb-4">
            {t('rescue:report.sentText')}
          </Text>

          <View className="bg-gray-100 px-4 py-2 rounded-lg mb-6">
            <Text className="text-xs font-mono text-gray-700">
              {isBangla ? 'ট্র্যাকিং আইডি: ' : 'Tracking ID: '}
              <Text className="font-bold">{submittedReportId}</Text>
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push(`/rescue/status?id=${submittedReportId}`)}
            className="w-full py-3.5 rounded-xl bg-primary items-center mb-3"
            activeOpacity={0.8}
          >
            <Text className="text-white font-bold">
              🔍 {isBangla ? 'অগ্রগতি ট্র্যাক করুন' : 'Track Status'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSubmittedReportId(null)}
            className="w-full py-3.5 rounded-xl bg-green-50 border border-green-300 items-center mb-3"
            activeOpacity={0.8}
          >
            <Text className="text-green-800 font-bold">
              {isBangla ? 'নতুন রিপোর্ট করুন' : 'Submit Another Report'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.back()}
            className="w-full py-3.5 rounded-xl border border-gray-300 items-center"
            activeOpacity={0.7}
          >
            <Text className="text-gray-700 font-semibold">
              {isBangla ? 'মূল পর্দায় ফিরে যান' : 'Back to Home'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <AnimalReportForm
          userPets={pets}
          onSubmit={handleSubmit}
          onCancel={() => router.back()}
          isSubmitting={isSubmitting}
        />
      )}
    </View>
  );
}
