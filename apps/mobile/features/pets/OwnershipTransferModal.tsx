import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocale, formatDate } from '@pranora/i18n';
import type { PetRow, PetOwnershipHistoryRow, OwnershipReason } from '@pranora/api';
import { useTheme } from '../../theme/ThemeProvider';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';

export interface OwnershipTransferModalProps {
  visible: boolean;
  pet: PetRow | null;
  history: PetOwnershipHistoryRow[];
  onClose: () => void;
  onTransfer: (payload: {
    pet_id: string;
    to_user_id: string;
    reason: OwnershipReason;
    note?: string;
  }) => Promise<{ error?: string }>;
  loadingHistory?: boolean;
}

const REASONS: OwnershipReason[] = [
  'adoption',
  'rescue_intake',
  'admin_transfer',
  'registered',
];

export function OwnershipTransferModal({
  visible,
  pet,
  history,
  onClose,
  onTransfer,
  loadingHistory = false,
}: OwnershipTransferModalProps) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing } = useTheme();
  const [toUserId, setToUserId] = useState('');
  const [reason, setReason] = useState<OwnershipReason>('adoption');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!pet) return null;

  const handleTransfer = async () => {
    if (!toUserId.trim()) {
      Alert.alert('Validation Error', t('pets:ownership.recipientUserId'));
      return;
    }

    Alert.alert(
      t('pets:ownership.transferTitle'),
      t('pets:ownership.transferConfirm'),
      [
        { text: t('pets:actions.cancel'), style: 'cancel' },
        {
          text: t('pets:ownership.transferButton'),
          style: 'destructive',
          onPress: async () => {
            setIsSubmitting(true);
            const res = await onTransfer({
              pet_id: pet.id,
              to_user_id: toUserId.trim(),
              reason,
              note: note.trim() || undefined,
            });
            setIsSubmitting(false);

            if (res.error) {
              Alert.alert('Error', res.error);
            } else {
              Alert.alert('Success', t('pets:ownership.transferSuccess'));
              setToUserId('');
              setNote('');
              onClose();
            }
          },
        },
      ]
    );
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={t('pets:ownership.transferTitle')}
      subtitle={`${pet.name} • ${t('pets:ownership.oneProfileForLife')}`}
    >
      <View
        style={{
          backgroundColor: colors.accentSoft,
          borderColor: colors.accent,
          borderWidth: 1,
          borderRadius: radius.md,
          padding: spacing.md,
          gap: spacing.sm,
        }}
      >
        <Text style={{ fontSize: 12.5, color: colors.text, fontWeight: '500', lineHeight: 18 }}>
          {t('pets:ownership.transferDesc')}
        </Text>
        {pet.rescue_case_id ? (
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: radius.sm,
              paddingHorizontal: 8,
              paddingVertical: 4,
              alignSelf: 'flex-start',
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.accent }}>
              {t('pets:ownership.rescuedBadge')}
            </Text>
          </View>
        ) : null}
      </View>

      <AppTextField
        label={`${t('pets:ownership.recipientUserId')} *`}
        value={toUserId}
        onChangeText={setToUserId}
        placeholder={t('pets:ownership.recipientPlaceholder')}
        autoCapitalize="none"
      />

      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
          {t('pets:ownership.reason')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {REASONS.map((r) => {
            const active = reason === r;
            return (
              <TouchableOpacity
                key={r}
                onPress={() => setReason(r)}
                style={{
                  minHeight: 40,
                  justifyContent: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                  borderWidth: 1,
                  backgroundColor: active ? colors.accent : colors.elevated,
                  borderColor: active ? colors.accent : colors.borderStrong,
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '600',
                    color: active ? colors.accentText : colors.text,
                  }}
                >
                  {t(`pets:ownership.reasons.${r}` as never)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <AppTextField
        label={t('pets:ownership.note')}
        value={note}
        onChangeText={setNote}
        placeholder={t('pets:ownership.notePlaceholder')}
        multiline
        numberOfLines={2}
      />

      <AppButton
        title={t('pets:ownership.transferButton')}
        onPress={handleTransfer}
        loading={isSubmitting}
        fullWidth
      />

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: spacing.lg,
          gap: spacing.sm,
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
          {t('pets:ownership.history')}
        </Text>

        {loadingHistory ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : history.length === 0 ? (
          <Text style={{ fontSize: 12.5, color: colors.textMuted, fontStyle: 'italic' }}>
            {t('pets:ownership.noHistory')}
          </Text>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {history.map((item) => (
              <View
                key={item.id}
                style={{
                  backgroundColor: colors.elevated,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  gap: 4,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text }}>
                    {t(`pets:ownership.reasons.${item.reason}` as never)}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {formatDate(item.created_at, locale)}
                  </Text>
                </View>
                {item.note ? (
                  <Text style={{ fontSize: 12, color: colors.textMuted, fontStyle: 'italic' }}>
                    "{item.note}"
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>
    </AppBottomSheet>
  );
}
