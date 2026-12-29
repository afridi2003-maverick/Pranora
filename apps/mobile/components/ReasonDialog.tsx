import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Btn, Dialog, Txt } from '../features/payments/kit';
import { AppTextField } from './ui';

interface ReasonDialogProps {
  title: string;
  text?: string;
  label: string;
  help?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Fewer letters than this cannot be sent. */
  minLength?: number;
  danger?: boolean;
  busy: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

/** A change that needs a written reason. */
export function ReasonDialog({
  title,
  text,
  label,
  help,
  confirmLabel,
  cancelLabel,
  minLength = 1,
  danger = true,
  busy,
  error,
  onConfirm,
  onClose,
}: ReasonDialogProps) {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      {text ? <Txt>{text}</Txt> : null}
      <AppTextField
        label={label}
        helperText={help}
        error={error ?? undefined}
        value={reason}
        onChangeText={setReason}
        maxLength={500}
        multiline
      />
      <Btn
        kind={danger ? 'danger' : 'primary'}
        label={confirmLabel}
        disabled={busy || reason.trim().length < minLength}
        onPress={() => onConfirm(reason.trim())}
      />
      <Btn
        kind="secondary"
        label={cancelLabel ?? t('common:actions.cancel')}
        disabled={busy}
        onPress={onClose}
      />
    </Dialog>
  );
}
