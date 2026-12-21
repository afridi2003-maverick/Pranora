import React, { useState } from 'react';
import { View, Alert } from 'react-native';
import { useLocale } from '@pranora/i18n';
import type { VaccinationRow } from '@pranora/api';
import { useTheme } from '../../theme/ThemeProvider';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';

export interface RecordVaccineModalProps {
  visible: boolean;
  vaccine: VaccinationRow | null;
  onClose: () => void;
  onRecord: (payload: {
    id: string;
    given_date: string;
    batch_no?: string;
  }) => Promise<{ error?: string }>;
}

export function RecordVaccineModal({
  visible,
  vaccine,
  onClose,
  onRecord,
}: RecordVaccineModalProps) {
  const { t } = useLocale();
  const { spacing } = useTheme();
  const [givenDate, setGivenDate] = useState(new Date().toISOString().split('T')[0] ?? '');
  const [batchNo, setBatchNo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!vaccine) return null;

  const handleSubmit = async () => {
    if (!givenDate || !givenDate.trim()) {
      Alert.alert('Validation Error', t('health:vaccines.givenDate'));
      return;
    }

    setIsSubmitting(true);
    const res = await onRecord({
      id: vaccine.id,
      given_date: givenDate.trim(),
      batch_no: batchNo.trim() || undefined,
    });
    setIsSubmitting(false);

    if (res.error) {
      Alert.alert('Error', res.error);
    } else {
      onClose();
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={t('health:vaccines.markGiven')}
      subtitle={vaccine.name}
    >
      <AppTextField
        label={`${t('health:vaccines.givenDate')} (YYYY-MM-DD) *`}
        value={givenDate}
        onChangeText={setGivenDate}
        placeholder="YYYY-MM-DD"
      />

      <AppTextField
        label={t('health:vaccines.batchNo')}
        value={batchNo}
        onChangeText={setBatchNo}
        placeholder={t('health:vaccines.batchPlaceholder')}
      />

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <AppButton title={t('pets:actions.cancel')} onPress={onClose} variant="outline" fullWidth />
        </View>
        <View style={{ flex: 1 }}>
          <AppButton
            title={t('pets:actions.save')}
            onPress={handleSubmit}
            loading={isSubmitting}
            fullWidth
          />
        </View>
      </View>
    </AppBottomSheet>
  );
}
