import React, { useState } from 'react';
import { View, Alert } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../../theme/ThemeProvider';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';

export interface UploadDocumentModalProps {
  visible: boolean;
  petId: string | null;
  onClose: () => void;
  onUpload: (payload: {
    pet_id: string;
    title: string;
    file_path: string;
    document_date?: string;
  }) => Promise<{ error?: string }>;
}

export function UploadDocumentModal({
  visible,
  petId,
  onClose,
  onUpload,
}: UploadDocumentModalProps) {
  const { t } = useLocale();
  const { spacing } = useTheme();
  const [title, setTitle] = useState('');
  const [filePath, setFilePath] = useState('');
  const [documentDate, setDocumentDate] = useState(
    new Date().toISOString().split('T')[0] ?? ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!petId) return null;

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Validation Error', t('health:medicalHistory.docTitle'));
      return;
    }
    if (!filePath.trim()) {
      Alert.alert('Validation Error', t('health:medicalHistory.fileUrl'));
      return;
    }

    setIsSubmitting(true);
    const res = await onUpload({
      pet_id: petId,
      title: title.trim(),
      file_path: filePath.trim(),
      document_date: documentDate.trim() || undefined,
    });
    setIsSubmitting(false);

    if (res.error) {
      Alert.alert('Error', res.error);
    } else {
      setTitle('');
      setFilePath('');
      onClose();
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={t('health:medicalHistory.uploadDoc')}
      subtitle={t('health:medicalHistory.ownerBadge')}
    >
      <AppTextField
        label={`${t('health:medicalHistory.docTitle')} *`}
        value={title}
        onChangeText={setTitle}
        placeholder={t('health:medicalHistory.docTitlePlaceholder')}
      />

      <AppTextField
        label={`${t('health:medicalHistory.fileUrl')} *`}
        value={filePath}
        onChangeText={setFilePath}
        placeholder={t('health:medicalHistory.fileUrlPlaceholder')}
        autoCapitalize="none"
      />

      <AppTextField
        label={`${t('health:medicalHistory.docDate')} (YYYY-MM-DD)`}
        value={documentDate}
        onChangeText={setDocumentDate}
        placeholder="YYYY-MM-DD"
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
