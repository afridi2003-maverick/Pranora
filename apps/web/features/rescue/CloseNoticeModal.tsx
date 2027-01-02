import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Modal } from '@pranora/ui';
import { useToast } from '../../components/ToastProvider';

/** Asks once more before a notice of a lost pet goes. */
export function CloseNoticeModal({
  title,
  text,
  action,
  onCancel,
  onConfirm,
}: {
  title: string;
  text: string;
  action: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useLocale();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function confirm() {
    setSaving(true);
    try {
      await onConfirm();
      showToast({ type: 'success', message: t('rescue:lost.closed') });
    } catch {
      setSaving(false);
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    }
  }

  return (
    <Modal isOpen onClose={onCancel} title={title}>
      <p className="text-base text-content-secondary">{text}</p>
      <div className="flex justify-end gap-2 pt-4">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          {t('common:actions.cancel')}
        </Button>
        <Button onClick={confirm} isLoading={saving}>
          {action}
        </Button>
      </div>
    </Modal>
  );
}
