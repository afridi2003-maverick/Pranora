import React, { useState, useEffect, useRef } from 'react';
import { Modal } from 'react-native';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from '../theme/primitives';
import { useLocale } from '@pranora/i18n';
import type { NearbyRescuer } from '@pranora/api';
import { AppButton } from '../../components/ui';

interface AssignRescuerModalProps {
  visible: boolean;
  onClose: () => void;
  caseId: string;
  reportSpecies?: string;
  reportArea?: string;
  lat?: number;
  lng?: number;
  onAssign: (caseId: string, rescuerId: string) => Promise<{ success: boolean; error?: string }>;
  onFindNearby: (params: { lat: number; lng: number; radius_m?: number }) => Promise<NearbyRescuer[]>;
}

export function AssignRescuerModal({
  visible,
  onClose,
  caseId,
  reportSpecies,
  reportArea,
  lat,
  lng,
  onAssign,
  onFindNearby,
}: AssignRescuerModalProps) {
  const { t, isBangla } = useLocale();
  const [search, setSearch] = useState('');
  const [radiusFilterKm, setRadiusFilterKm] = useState<number | 'all'>('all');
  const [activeList, setActiveList] = useState<NearbyRescuer[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  // The caller makes a new function on every render
  const findNearby = useRef(onFindNearby);
  findNearby.current = onFindNearby;
  const [isSubmittingId, setIsSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!visible) return;
    setActiveList([]);
    if (lat == null || lng == null) {
      setStatus('ready');
      return;
    }
    setStatus('loading');
    findNearby
      .current({ lat, lng, radius_m: radiusFilterKm === 'all' ? undefined : radiusFilterKm * 1000 })
      .then((found) => {
        if (!active) return;
        setActiveList(found);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [visible, lat, lng, radiusFilterKm, attempt]);

  const filteredRescuers = activeList
    .filter((r) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (r.display_name ?? '').toLowerCase().includes(q);
    })
    .sort((a, b) => a.distance_meters - b.distance_meters);

  const handleAssignClick = async (rescuerId: string) => {
    setIsSubmittingId(rescuerId);
    setError(null);
    try {
      const res = await onAssign(caseId, rescuerId);
      if (res.success) {
        onClose();
      } else if (res.error) {
        setError(res.error);
      }
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setIsSubmittingId(null);
    }
  };

  const RADIUS_PILLS: (number | 'all')[] = ['all', 5, 10, 25];

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View className="flex-1 bg-white">
        {/* Header */}
        <View className="flex-row items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
          <Text className="text-base font-bold text-gray-900">
            {isBangla ? 'উদ্ধারকারী নিয়োগ' : 'Assign Rescuer'}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            className="w-8 h-8 rounded-full bg-gray-200 items-center justify-center"
          >
            <Text className="text-gray-700 font-bold text-sm">✕</Text>
          </TouchableOpacity>
        </View>

        <View className="p-4 flex-1">
          {/* Case Info */}
          <View className="p-3 rounded-xl bg-gray-50 border border-gray-200 mb-3">
            <Text className="text-xs font-mono text-gray-600 mb-1">
              {isBangla ? 'কেস আইডি:' : 'Case ID:'} {caseId}
            </Text>
            <View className="flex-row items-center gap-2 flex-wrap">
              {reportSpecies && (
                <Text className="text-xs font-bold text-gray-900 capitalize">
                  🐾 {t(`pets:species.${reportSpecies}`)}
                </Text>
              )}
              {reportArea && (
                <Text className="text-xs text-gray-600">
                  📍 {reportArea}
                </Text>
              )}
              {lat != null && lng != null && (
                <Text className="text-[11px] text-green-700 font-semibold">
                  🎯 GPS
                </Text>
              )}
            </View>
          </View>

          {error && (
            <View className="p-2.5 rounded-lg bg-red-50 border border-red-200 mb-3">
              <Text className="text-xs text-red-700">{error}</Text>
            </View>
          )}

          {/* Radius Filter */}
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-xs font-semibold text-gray-700">
              {isBangla ? 'দূরত্ব:' : 'Radius:'}
            </Text>
            <View className="flex-row gap-1.5">
              {RADIUS_PILLS.map((p) => (
                <TouchableOpacity
                  key={String(p)}
                  onPress={() => setRadiusFilterKm(p)}
                  className={`px-2.5 py-1 rounded-lg border ${
                    radiusFilterKm === p
                      ? 'bg-primary border-primary'
                      : 'bg-gray-100 border-gray-200'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-bold ${
                      radiusFilterKm === p ? 'text-white' : 'text-gray-700'
                    }`}
                  >
                    {p === 'all'
                      ? isBangla ? 'সকল' : 'All'
                      : `${p} ${isBangla ? 'কিমি' : 'km'}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Search */}
          <TextInput
            placeholder={
              isBangla
                ? 'উদ্ধারকারীর নাম...'
                : 'Search rescuer by name...'
            }
            value={search}
            onChangeText={setSearch}
            className="border border-gray-300 rounded-xl px-3 py-2 text-sm text-gray-900 bg-gray-50 mb-3"
          />

          {/* List */}
          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            {filteredRescuers.map((rescuer) => {
              const isBusy = rescuer.active_cases_count >= 2 || !rescuer.is_available;
              const isThisSubmitting = isSubmittingId === rescuer.rescuer_id;
              const coversSpecies =
                reportSpecies &&
                rescuer.species?.some((s) => s === reportSpecies);

              return (
                <View
                  key={rescuer.rescuer_id}
                  className="p-3 rounded-xl border border-gray-200 mb-3 flex-row items-center justify-between"
                >
                  <View className="flex-1 mr-2">
                    <View className="flex-row items-center gap-1 flex-wrap">
                      <Text className="font-bold text-sm text-gray-900">
                        {rescuer.display_name || (isBangla ? 'উদ্ধারকারী' : 'Rescuer')}
                      </Text>
                      <Text className="text-xs">☑️</Text>

                      {rescuer.distance_meters != null && (
                        <View className="px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200">
                          <Text className="text-[10px] font-bold text-blue-800">
                            🚗 {(rescuer.distance_meters / 1000).toFixed(1)} {isBangla ? 'কিমি' : 'km'}
                          </Text>
                        </View>
                      )}

                      {rescuer.radius_km != null && (
                        <View className="px-1.5 py-0.5 rounded-full bg-gray-100">
                          <Text className="text-[10px] text-gray-600">
                            🎯 {rescuer.radius_km} {isBangla ? 'কিমি' : 'km'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View className="flex-row items-center gap-1.5 mt-1 flex-wrap">
                      <View
                        className={`px-2 py-0.5 rounded-full ${
                          rescuer.active_cases_count === 0 ? 'bg-green-100' : 'bg-amber-100'
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${
                            rescuer.active_cases_count === 0 ? 'text-green-800' : 'text-amber-800'
                          }`}
                        >
                          {isBangla
                            ? `${rescuer.active_cases_count}টি সক্রিয় কেস`
                            : `${rescuer.active_cases_count} active cases`}
                        </Text>
                      </View>

                      {!rescuer.is_available && (
                        <Text className="text-[10px] text-gray-400 italic">
                          ({isBangla ? 'অনুপলব্ধ' : 'Unavailable'})
                        </Text>
                      )}

                      {coversSpecies && (
                        <View className="px-1.5 py-0.5 rounded bg-green-50">
                          <Text className="text-[10px] text-green-700 font-bold">
                            ⭐ {isBangla ? 'উপযুক্ত প্রজাতি' : 'Match'}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleAssignClick(rescuer.rescuer_id)}
                    disabled={isThisSubmitting || Boolean(isSubmittingId)}
                    className="px-3.5 py-2 rounded-xl bg-primary items-center justify-center"
                  >
                    {isThisSubmitting ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text className="text-white text-xs font-bold">
                        {isBusy
                          ? isBangla ? 'তবুও নিয়োগ' : 'Assign'
                          : isBangla ? 'নিয়োগ' : 'Assign'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}

            {status === 'loading' && <ActivityIndicator size="small" />}
            {status === 'error' && (
              <AppButton
                title={`${t('common:load.failed')} ${t('common:load.retry')}`}
                variant="outline"
                onPress={() => setAttempt((n) => n + 1)}
              />
            )}
            {status === 'ready' && filteredRescuers.length === 0 && (
              <Text className="text-xs text-gray-400 text-center py-6">
                {isBangla
                  ? 'কোনো উদ্ধারকারী খুঁজে পাওয়া যায়নি।'
                  : 'No rescuers found within selected radius.'}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

