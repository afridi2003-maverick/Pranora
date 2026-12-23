import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocale, formatPetAge } from '@pranora/i18n';
import type { PetRow, BreedRow, AddPetPayload, PetOwnershipHistoryRow, OwnershipReason } from '@pranora/api';
import { useTheme } from '../../theme/ThemeProvider';
import { AppButton, AppCardSkeleton, AppStateView } from '../../components/ui';
import { PetForm } from './PetForm';
import { OwnershipTransferModal } from './OwnershipTransferModal';

interface PetListScreenProps {
  pets: PetRow[];
  breeds: BreedRow[];
  onAddPet: (payload: AddPetPayload) => Promise<{ error?: string }>;
  onEditPet: (id: string, payload: AddPetPayload) => Promise<{ error?: string }>;
  onDeletePet: (id: string) => Promise<{ error?: string }>;
  onTransferPet?: (payload: {
    pet_id: string;
    to_user_id: string;
    reason: OwnershipReason;
    note?: string;
  }) => Promise<{ error?: string }>;
  onFetchHistory?: (petId: string) => Promise<PetOwnershipHistoryRow[]>;
  loading?: boolean;
}

export function PetListScreen({
  pets,
  breeds,
  onAddPet,
  onEditPet,
  onDeletePet,
  onTransferPet,
  onFetchHistory,
  loading = false,
}: PetListScreenProps) {
  const { t, locale } = useLocale();
  const { colors, spacing } = useTheme();
  const [view, setView] = useState<'list' | 'add' | 'edit'>('list');
  const [selectedPet, setSelectedPet] = useState<PetRow | null>(null);
  const [transferringPet, setTransferringPet] = useState<PetRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 450);
  }, []);
  const [history, setHistory] = useState<PetOwnershipHistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleOpenTransfer = async (pet: PetRow) => {
    setTransferringPet(pet);
    if (onFetchHistory) {
      setLoadingHistory(true);
      const res = await onFetchHistory(pet.id);
      setHistory(res);
      setLoadingHistory(false);
    }
  };

  const handleStartAdd = () => {
    setSelectedPet(null);
    setView('add');
  };

  const handleStartEdit = (pet: PetRow) => {
    setSelectedPet(pet);
    setView('edit');
  };

  const handleConfirmDelete = (pet: PetRow) => {
    Alert.alert(
      t('pets:delete'),
      t('pets:deleteConfirm'),
      [
        { text: t('pets:actions.cancel'), style: 'cancel' },
        {
          text: t('pets:actions.delete'),
          style: 'destructive',
          onPress: async () => {
            const res = await onDeletePet(pet.id);
            if (res.error) {
              Alert.alert('Error', res.error);
            }
          },
        },
      ]
    );
  };

  const handleSubmit = async (payload: AddPetPayload) => {
    setIsSubmitting(true);
    let res: { error?: string };
    if (view === 'edit' && selectedPet) {
      res = await onEditPet(selectedPet.id, payload);
    } else {
      res = await onAddPet(payload);
    }
    setIsSubmitting(false);

    if (!res.error) {
      setView('list');
      setSelectedPet(null);
    }
    return res;
  };

  if (view === 'add' || view === 'edit') {
    return (
      <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
        <PetForm
          breeds={breeds}
          initialValues={selectedPet ?? undefined}
          onSubmit={handleSubmit}
          onCancel={() => {
            setView('list');
            setSelectedPet(null);
          }}
          isSubmitting={isSubmitting}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Action Bar */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          backgroundColor: colors.card,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>
          {t('pets:myPets')}
        </Text>
        <AppButton title={`+ ${t('pets:add')}`} onPress={handleStartAdd} variant="primary" />
      </View>

      {/* Content */}
      {loading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <AppCardSkeleton />
          <AppCardSkeleton />
        </View>
      ) : pets.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: spacing.lg }}>
          <AppStateView
            icon="paw"
            title={t('pets:noPets')}
            description={t('pets:noPetsDesc')}
            actionTitle={`+ ${t('pets:add')}`}
            onAction={handleStartAdd}
          />
        </View>
      ) : (
        <FlatList
          data={pets}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => {
            const breedName = item.breed
              ? (locale === 'bn' && item.breed.name_bn ? item.breed.name_bn : item.breed.name_en)
              : item.breed_other ?? t('pets:fields.breedUnknown');

            const ageStr = item.date_of_birth
              ? `${item.birth_approx ? (locale === 'bn' ? 'প্রায় ' : 'approx. ') : ''}${formatPetAge(item.date_of_birth, locale)}`
              : null;

            return (
              <View className="bg-white rounded-xl p-4 mb-4 border border-gray-200 shadow-sm">
                <View className="flex-row items-center gap-3 mb-3">
                  <View className="w-12 h-12 rounded-full bg-green-50 items-center justify-center">
                    <Text className="text-2xl">
                      {item.species === 'dog' ? '🐕' :
                       item.species === 'cat' ? '🐈' :
                       item.species === 'bird' ? '🐦' :
                       item.species === 'rabbit' ? '🐰' :
                       item.species === 'fish' ? '🐟' : '🐾'}
                    </Text>
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-lg font-bold text-gray-900">{item.name}</Text>
                      {item.rescue_case_id ? (
                        <View className="bg-green-100 rounded-md px-1.5 py-0.5">
                          <Text className="text-[10px] font-bold text-green-800">
                            🛟 {t('pets:ownership.rescuedBadge')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text className="text-xs text-gray-500">
                      {t(`pets:species.${item.species}`)} • {breedName}
                    </Text>
                  </View>
                </View>

                <View className="flex-row flex-wrap gap-y-1 gap-x-4 border-t border-gray-100 pt-2 mb-3">
                  {ageStr && (
                    <Text className="text-xs text-gray-600">
                      🎂 {ageStr}
                    </Text>
                  )}
                  <Text className="text-xs text-gray-600">
                    ⚤ {t(`pets:gender.${item.gender}`)}
                  </Text>
                  {item.weight_kg != null && (
                    <Text className="text-xs text-gray-600">
                      ⚖️ {item.weight_kg} kg
                    </Text>
                  )}
                </View>

                <View className="flex-row gap-2 border-t border-gray-100 pt-2">
                  <TouchableOpacity
                    onPress={() => handleStartEdit(item)}
                    className="flex-1 py-2 rounded-lg bg-gray-100 items-center"
                  >
                    <Text className="text-xs font-semibold text-gray-800">{t('pets:edit')}</Text>
                  </TouchableOpacity>
                  {onTransferPet && (
                    <TouchableOpacity
                      onPress={() => handleOpenTransfer(item)}
                      className="flex-1 py-2 rounded-lg bg-green-50 items-center border border-green-200"
                    >
                      <Text className="text-xs font-semibold text-green-800">
                        🔄 {t('pets:ownership.transferButton')}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => handleConfirmDelete(item)}
                    className="px-3 py-2 rounded-lg bg-red-50 items-center"
                  >
                    <Text className="text-xs font-semibold text-red-600">{t('pets:delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {onTransferPet && (
        <OwnershipTransferModal
          visible={!!transferringPet}
          pet={transferringPet}
          history={history}
          onClose={() => {
            setTransferringPet(null);
            setHistory([]);
          }}
          onTransfer={onTransferPet}
          loadingHistory={loadingHistory}
        />
      )}
    </SafeAreaView>
  );
}
