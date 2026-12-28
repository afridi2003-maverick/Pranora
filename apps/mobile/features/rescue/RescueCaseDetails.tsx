import React, { useState } from 'react';
import { Image, Linking } from 'react-native';
import { View, Text, ScrollView, TouchableOpacity } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import type { RescueOutcome } from '@pranora/types';
import type { RescueCaseFullDetails } from './caseDetailMockData';
import { CaseUpdateTimeline } from './CaseUpdateTimeline';
import { AddCaseUpdateForm } from './AddCaseUpdateForm';
import { CloseCaseOutcomeModal } from './CloseCaseOutcomeModal';
import { UrgentReportAlertBanner } from './UrgentReportAlertBanner';
import { DuplicateReportsCard } from './DuplicateReportsCard';
import { buildDirectionsUrl, isOpenCase, type PotentialDuplicateReport } from '@pranora/api';

interface RescueCaseDetailsProps {
  details: RescueCaseFullDetails;
  /** Shelters and admins send rescuers and merge reports; rescuers only work on their case. */
  canDispatch: boolean;
  duplicates: PotentialDuplicateReport[];
  onAddUpdate: (note: string, photos: string[]) => Promise<{ error?: string }>;
  onCloseCase: (outcome: RescueOutcome, note: string | null) => Promise<{ error?: string }>;
  onMergeDuplicate: (duplicateId: string, targetId: string) => Promise<{ success: boolean; error?: string }>;
}

export function RescueCaseDetails({
  details,
  canDispatch,
  duplicates,
  onAddUpdate,
  onCloseCase,
  onMergeDuplicate,
}: RescueCaseDetailsProps) {
  const { t, isBangla } = useLocale();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);

  const { rescueCase, report, updates } = details;

  const isCritical = report.urgency === 'critical';
  const isClosed = !isOpenCase(rescueCase.status);

  return (
    <ScrollView className="flex-1 bg-white p-4" showsVerticalScrollIndicator={false}>
      {canDispatch && rescueCase.status === 'under_review' && <UrgentReportAlertBanner report={report} />}
      {canDispatch && (
        <DuplicateReportsCard
          currentReport={report}
          duplicates={duplicates}
          onMergeDuplicate={onMergeDuplicate}
        />
      )}

      {/* 1. Header Card */}
      <View className="bg-white rounded-2xl border border-gray-200 p-4 mb-4 shadow-sm">
        <View className="flex-row items-center justify-between pb-3 border-b border-gray-100 mb-3">
          <View className="flex-row items-center gap-2">
            <Text className="text-3xl">
              {report.kind === 'injured'
                ? '🚑'
                : report.kind === 'lost'
                ? '🔍'
                : report.kind === 'found'
                ? '🐾'
                : '📦'}
            </Text>
            <View>
              <Text className="text-base font-bold text-gray-900">
                {t(`pets:species.${report.species}`)} · {t(`rescue:report.types.${report.kind}`)}
              </Text>
              <Text className="text-[11px] font-mono text-gray-400">
                {isBangla ? 'কেস' : 'Case'} #{rescueCase.id.slice(0, 8)}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-1.5">
            <View
              className={`px-2.5 py-0.5 rounded-full ${
                isCritical
                  ? 'bg-red-600'
                  : report.urgency === 'high'
                  ? 'bg-amber-600'
                  : 'bg-green-700'
              }`}
            >
              <Text className="text-white text-[10px] font-bold">
                {t(`dash-work:rescuer.urgency.${report.urgency}`)}
              </Text>
            </View>

            <View
              className={`px-2.5 py-0.5 rounded-full ${
                isClosed ? 'bg-gray-200' : 'bg-green-50 border border-green-200'
              }`}
            >
              <Text
                className={`text-[10px] font-semibold capitalize ${
                  isClosed ? 'text-gray-800' : 'text-green-800'
                }`}
              >
                {t(`dash-consumer:reports.status.${rescueCase.status}`)}
              </Text>
            </View>
          </View>
        </View>

        {/* Closed Outcome Banner */}
        {isClosed && rescueCase.outcome && (
          <View className="p-3 rounded-xl bg-green-50 border border-green-300 mb-3">
            <View className="flex-row items-center justify-between mb-1">
              <View className="flex-row items-center gap-1.5">
                <Text className="text-base">🏆</Text>
                <Text className="text-xs font-bold text-green-900">
                  {isBangla ? 'কেস সম্পন্ন (ফলাফল)' : 'Case Closed (Outcome)'}
                </Text>
              </View>
              <View className="px-2 py-0.5 rounded-full bg-green-200">
                <Text className="text-[10px] font-bold text-green-900">
                  {t(`dash-work:rescuer.outcome.${rescueCase.outcome}`)}
                </Text>
              </View>
            </View>
            {!!rescueCase.outcome_note && (
              <Text className="text-xs text-green-800 italic">
                "{rescueCase.outcome_note}"
              </Text>
            )}
          </View>
        )}

        {/* Photos */}
        {report.photos && report.photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2 mb-3">
            {report.photos.map((src, idx) => (
              <Image
                key={idx}
                source={{ uri: src }}
                className="w-28 h-28 rounded-xl bg-gray-100"
                resizeMode="cover"
              />
            ))}
          </ScrollView>
        )}

        {/* Location & Details */}
        <View className="mb-3">
          <Text className="text-xs font-bold text-gray-900 mb-1">
            📍 {report.area_text || (isBangla ? 'এলাকা নির্ধারিত নয়' : 'Location unspecified')}
          </Text>
          {!!report.description && (
            <Text className="text-xs text-gray-600 leading-4 p-2.5 bg-gray-50 rounded-xl border border-gray-100">
              {report.description}
            </Text>
          )}
        </View>

        {report.lat != null && report.lng != null && (
          <TouchableOpacity
            onPress={() => Linking.openURL(buildDirectionsUrl(report.lat!, report.lng!))}
            className="w-full py-3.5 rounded-xl border border-green-300 bg-green-50 items-center mb-2"
          >
            <Text className="text-green-800 font-bold text-sm">{t('map:clinic.directions')}</Text>
          </TouchableOpacity>
        )}

        {/* Confidential Call Hotline */}
        {!!report.contact_phone && (
          <View className="p-2.5 rounded-xl bg-green-50 border border-green-200 flex-row items-center justify-between mb-2">
            <View>
              <Text className="text-[10px] text-green-900 font-semibold">
                📞 {isBangla ? 'রিপোর্টার হটলাইন (গোপনীয়)' : 'Reporter (Confidential)'}
              </Text>
              <Text className="text-xs font-mono font-bold text-green-800">
                {report.contact_phone}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${report.contact_phone}`)}
              className="px-4 py-3.5 rounded-lg bg-green-700"
            >
              <Text className="text-white text-xs font-bold">
                {isBangla ? 'কল' : 'Call'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Close Case action trigger */}
        {!isClosed && (
          <TouchableOpacity
            onPress={() => setIsCloseModalOpen(true)}
            className="w-full py-3.5 rounded-xl bg-red-50 border border-red-200 items-center mt-2"
          >
            <Text className="text-red-700 font-bold text-xs">
              🔒 {isBangla ? 'কেস সমাপ্ত করুন' : 'Close Case'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 2. Add Update Form */}
      {!isClosed && <AddCaseUpdateForm onSubmit={onAddUpdate} />}

      {/* 3. Timeline */}
      <CaseUpdateTimeline updates={updates} />

      {/* 4. Close Case Modal */}
      <CloseCaseOutcomeModal
        visible={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        caseId={rescueCase.id}
        animalSpecies={t(`pets:species.${report.species}`)}
        isLostReport={report.kind === 'lost' || report.kind === 'found'}
        onSubmit={async ({ outcome, note }) => {
          setIsSubmitting(true);
          const result = await onCloseCase(outcome, note ?? null);
          setIsSubmitting(false);
          return result;
        }}
        isSubmitting={isSubmitting}
      />
    </ScrollView>
  );
}
