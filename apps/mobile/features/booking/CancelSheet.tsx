import React, { useState } from 'react';
import { Text } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { CANCELLATION_REASONS } from '@pranora/api';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from './ChoiceChip';

type Reason = (typeof CANCELLATION_REASONS)[number];

/** The English value is what gets saved. Only the label is translated. */
const REASON_LABELS: Record<Reason, string> = {
  'Schedule conflict': 'schedule',
  'Pet health improved / not needed': 'improved',
  'Found alternative care': 'alternative',
  'Financial reasons': 'financial',
  'Emergency arose': 'emergency',
  Other: 'other',
};

/** A saved reason in the reader's language. What the person typed stays as it is. */
export function cancelReasonText(saved: string | null | undefined, t: (key: string) => string) {
  const known = CANCELLATION_REASONS.find((reason) => saved === reason || saved?.startsWith(`${reason}: `));
  return known && saved ? t(`booking:cancelReasons.${REASON_LABELS[known]}`) + saved.slice(known.length) : saved;
}

interface CancelSheetProps {
  onClose: () => void;
  onConfirm: (reason: string) => Promise<{ error?: string }>;
}

export function CancelSheet({ onClose, onConfirm }: CancelSheetProps) {
  const { t } = useLocale();
  const { colors, typography } = useTheme();
  const [reason, setReason] = useState<Reason>(CANCELLATION_REASONS[0]);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = async () => {
    setIsSaving(true);
    const typed = note.trim();
    const result = await onConfirm(!typed ? reason : reason === 'Other' ? typed : `${reason}: ${typed}`);
    setIsSaving(false);
    if (result.error) setError(result.error);
    else onClose();
  };

  return (
    <AppBottomSheet visible onClose={onClose} title={t('booking:cancel.label')} subtitle={t('booking:cancel.confirm')}>
      {CANCELLATION_REASONS.map((value) => (
        <ChoiceChip
          key={value}
          label={t(`booking:cancelReasons.${REASON_LABELS[value]}`)}
          isSelected={value === reason}
          onPress={() => setReason(value)}
        />
      ))}
      <AppTextField label={t('booking:details.note')} value={note} onChangeText={setNote} multiline />
      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton title={t('booking:cancel.label')} variant="danger" loading={isSaving} onPress={confirm} />
      <AppButton title={t('booking:details.keep')} variant="outline" disabled={isSaving} onPress={onClose} />
    </AppBottomSheet>
  );
}
