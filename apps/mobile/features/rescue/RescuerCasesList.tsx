import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import { isOpenCase, type RescueAssignmentWithReport } from '@pranora/api';
import { FinishedCases } from './FinishedCases';
import { RescuerAssignmentCard } from './RescuerAssignmentCard';

interface RescuerCasesListProps {
  items: RescueAssignmentWithReport[];
  onRespond: (assignmentId: string, accept: boolean, declineReason?: string) => Promise<{ error?: string }>;
  onViewCase: (caseId: string) => void;
}

export function RescuerCasesList({ items, onRespond, onViewCase }: RescuerCasesListProps) {
  const { t, isBangla } = useLocale();
  const [activeTab, setActiveTab] = useState<'offered' | 'accepted' | 'past' | 'all'>('offered');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const isOffered = (i: RescueAssignmentWithReport) => i.assignment.status === 'offered';
  const isActive = (i: RescueAssignmentWithReport) =>
    i.assignment.status === 'accepted' && isOpenCase(i.rescueCase.status);
  const offeredCount = items.filter(isOffered).length;
  const acceptedCount = items.filter(isActive).length;

  const handleRespond = async (assignmentId: string, accept: boolean, declineReason?: string) => {
    setIsSubmitting(true);
    setError(undefined);
    const result = await onRespond(assignmentId, accept, declineReason);
    setIsSubmitting(false);
    setError(result.error);
    if (accept && !result.error) setActiveTab('accepted');
  };

  const filteredItems =
    activeTab === 'offered' ? items.filter(isOffered) : activeTab === 'accepted' ? items.filter(isActive) : items;

  return (
    <View className="bg-white">
      {/* Tabs */}
      <View className="flex-row items-end border-b border-gray-200 mb-4">
        <TouchableOpacity
          onPress={() => setActiveTab('offered')}
          className={`py-3.5 px-2 border-b-2 flex-row items-center gap-1.5 ${
            activeTab === 'offered' ? 'border-primary' : 'border-transparent'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              activeTab === 'offered' ? 'text-primary font-bold' : 'text-gray-500'
            }`}
          >
            🔔 {isBangla ? 'নতুন অফার' : 'Offered'}
          </Text>
          {offeredCount > 0 && (
            <View className="px-1.5 py-0.2 rounded-full bg-amber-500">
              <Text className="text-white text-[10px] font-bold">{offeredCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('accepted')}
          className={`py-3.5 px-2 border-b-2 flex-row items-center gap-1.5 ${
            activeTab === 'accepted' ? 'border-primary' : 'border-transparent'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              activeTab === 'accepted' ? 'text-primary font-bold' : 'text-gray-500'
            }`}
          >
            🏃 {isBangla ? 'চলমান কেস' : 'In Progress'}
          </Text>
          {acceptedCount > 0 && (
            <View className="px-1.5 py-0.2 rounded-full bg-green-600">
              <Text className="text-white text-[10px] font-bold">{acceptedCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('past')}
          className={`py-3.5 px-2 border-b-2 ${
            activeTab === 'past' ? 'border-primary' : 'border-transparent'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              activeTab === 'past' ? 'text-primary font-bold' : 'text-gray-500'
            }`}
          >
            {t('dash-work:rescuer.casesPage.past')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('all')}
          className={`py-3.5 px-2 border-b-2 ${
            activeTab === 'all' ? 'border-primary' : 'border-transparent'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              activeTab === 'all' ? 'text-primary font-bold' : 'text-gray-500'
            }`}
          >
            📋 {isBangla ? 'সকল' : 'All'}
          </Text>
        </TouchableOpacity>
      </View>

      {!!error && (
        <View className="p-3 rounded-xl bg-red-50 border border-red-200 mb-3">
          <Text accessibilityRole="alert" className="text-sm text-red-700">{error}</Text>
        </View>
      )}

      {/* Cards List */}
      {activeTab === 'past' ? (
        <FinishedCases />
      ) : filteredItems.length > 0 ? (
        <View className="pb-8">
          {filteredItems.map((item) => (
            <RescuerAssignmentCard
              key={item.assignment.id}
              item={item}
              onRespond={handleRespond}
              onViewCase={onViewCase}
              isSubmitting={isSubmitting}
            />
          ))}
        </View>
      ) : (
        <View className="items-center justify-center p-8 border border-dashed border-gray-200 rounded-2xl bg-gray-50 my-6">
          <Text className="text-3xl mb-2">🚑</Text>
          <Text className="text-sm font-semibold text-gray-800 mb-1 text-center">
            {activeTab === 'offered'
              ? isBangla ? 'কোনো নতুন কেস অফার নেই' : 'No pending offers'
              : isBangla ? 'কোনো রেকর্ড পাওয়া যায়নি' : 'No cases in this tab'}
          </Text>
          <Text className="text-xs text-gray-500 text-center">
            {isBangla
              ? 'আপনার এলাকায় জরুরি কেস রিপোর্ট হলে সরাসরি এখানে দেখতে পাবেন।'
              : 'New dispatch offers will appear here automatically.'}
          </Text>
        </View>
      )}
    </View>
  );
}
