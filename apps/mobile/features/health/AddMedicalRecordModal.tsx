import React, { useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { useLocale } from '@pranora/i18n';
import type { AddMedicalRecordPayload } from '@pranora/api';
import { useTheme } from '../../theme/ThemeProvider';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';

export interface AddMedicalRecordModalProps {
  visible: boolean;
  petId: string | null;
  onClose: () => void;
  onSubmit: (payload: AddMedicalRecordPayload) => Promise<{ error?: string }>;
}

export function AddMedicalRecordModal({
  visible,
  petId,
  onClose,
  onSubmit,
}: AddMedicalRecordModalProps) {
  const { t } = useLocale();
  const { colors, radius, spacing } = useTheme();
  const [diagnosis, setDiagnosis] = useState('');
  const [findings, setFindings] = useState('');
  const [treatment, setTreatment] = useState('');
  const [notes, setNotes] = useState('');
  const [medicine, setMedicine] = useState('');
  const [dosage, setDosage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!petId) return null;

  const handleSubmit = async () => {
    if (!diagnosis.trim()) {
      Alert.alert('Validation Error', t('health:medicalHistory.diagnosis'));
      return;
    }

    setIsSubmitting(true);
    const prescriptions = medicine.trim()
      ? [
          {
            medicine: medicine.trim(),
            dosage: dosage.trim() || null,
            frequency: null,
            duration_days: null,
            instructions: null,
          },
        ]
      : [];

    const res = await onSubmit({
      pet_id: petId,
      vet_id: 'vet-current-user',
      visit_date: new Date().toISOString().split('T')[0] ?? '',
      diagnosis: diagnosis.trim(),
      findings: findings.trim() || null,
      treatment: treatment.trim() || null,
      notes: notes.trim() || null,
      attachments: [],
      prescriptions,
    });
    setIsSubmitting(false);

    if (res.error) {
      Alert.alert('Error', res.error);
    } else {
      setDiagnosis('');
      setFindings('');
      setTreatment('');
      setNotes('');
      setMedicine('');
      setDosage('');
      onClose();
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={t('health:medicalHistory.addRecord')}
      subtitle={t('health:medicalHistory.vetBadge')}
    >
      <AppTextField
        label={`${t('health:medicalHistory.diagnosis')} *`}
        value={diagnosis}
        onChangeText={setDiagnosis}
        placeholder="e.g. Feline Upper Respiratory Infection"
      />

      <AppTextField
        label={t('health:medicalHistory.findings')}
        value={findings}
        onChangeText={setFindings}
        placeholder="e.g. Mild fever, nasal discharge"
        multiline
        numberOfLines={2}
      />

      <AppTextField
        label={t('health:medicalHistory.treatment')}
        value={treatment}
        onChangeText={setTreatment}
        placeholder="e.g. Nebulization and fluid therapy"
        multiline
        numberOfLines={2}
      />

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
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
          {t('health:medicalHistory.prescription')}
        </Text>
        <AppTextField
          value={medicine}
          onChangeText={setMedicine}
          placeholder="Medicine Name (e.g. Amoxicillin)"
        />
        <AppTextField
          value={dosage}
          onChangeText={setDosage}
          placeholder="Dosage & Frequency (e.g. 50mg twice daily, 7 days)"
        />
      </View>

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
