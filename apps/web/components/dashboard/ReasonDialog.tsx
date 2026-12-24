'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';

const MIN_REASON = 10;
const MAX_REASON = 500;

interface ReasonDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  /** Red confirm button, for removing or suspending. */
  danger?: boolean;
  /** Return an error message to keep the dialog open, or null when it worked. */
  onConfirm: (reason: string) => Promise<string | null>;
  onClose: () => void;
}

/** Confirms an important change and asks why. The browser's own dialog keeps focus inside it. */
export function ReasonDialog({
  title,
  text,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: ReasonDialogProps) {
  const { t } = useLocale();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (reason.trim().length < MIN_REASON) {
      setError(t('dash-admin:reason.tooShort'));
      return;
    }
    setSaving(true);
    setError(null);
    const problem = await onConfirm(reason.trim());
    setSaving(false);
    if (problem) setError(problem);
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-stroke-medium bg-app-card p-6 text-content-primary backdrop:bg-black/60"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <h2 id={`${id}-title`} className="text-xl font-bold">
          {title}
        </h2>
        <p id={`${id}-text`} className="text-base text-content-secondary">
          {text}
        </p>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-reason`} className="block text-sm font-medium">
            {t('dash-admin:reason.label')}
          </label>
          <textarea
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={MAX_REASON}
            rows={3}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
            className="w-full rounded-xl border border-stroke-medium bg-app-card p-3 text-base text-content-primary"
          />
          <p id={`${id}-help`} className="text-sm text-content-secondary">
            {t('dash-admin:reason.help')}
          </p>
          {error && (
            <p id={`${id}-error`} role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
            {t('dash-admin:reason.cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={saving}>
            {saving ? t('dash-admin:reason.saving') : confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
