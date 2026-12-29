import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Btn, Dialog, Txt } from '../features/payments/kit';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Asks once more before a change that matters. */
export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const { t } = useLocale();
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <Txt>{text}</Txt>
      <Btn
        kind={danger ? 'danger' : 'primary'}
        label={confirmLabel}
        disabled={busy}
        onPress={onConfirm}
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
