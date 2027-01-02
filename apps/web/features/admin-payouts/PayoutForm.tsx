'use client';

import React, { useId, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Input, Textarea } from '@pranora/ui';

/** Accepted, the money was sent, or refused. */
export type PayoutAction = 'processing' | 'completed' | 'rejected';

interface PayoutFormProps {
  action: PayoutAction;
  isSaving: boolean;
  onCancel: () => void;
  onSave: (reference: string, note: string) => void;
}

/** Starts empty for every payout, so one payout's reference is never saved on another. */
export function PayoutForm({ action, isSaving, onCancel, onSave }: PayoutFormProps) {
  const { t } = useLocale();
  const id = useId();
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const needsReference = action === 'completed';
  const label = { processing: 'accept', completed: 'record', rejected: 'reject' }[action];

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(reference.trim(), note.trim());
      }}
    >
      {needsReference && (
        <div>
          <label htmlFor={`${id}-ref`} className="mb-1 block text-sm font-semibold text-content-primary">
            {t('dash-admin:payouts.referenceLabel')}
          </label>
          <Input
            id={`${id}-ref`}
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
            className="w-full"
          />
        </div>
      )}
      {action !== 'processing' && (
        <div>
          <label htmlFor={`${id}-note`} className="mb-1 block text-sm font-semibold text-content-primary">
            {t('dash-admin:payouts.note')}
          </label>
          <Textarea
            id={`${id}-note`}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full"
          />
        </div>
      )}
      {action !== 'rejected' && (
        <p className="text-sm text-content-secondary">
          {t(`dash-admin:payouts.${needsReference ? 'emailNote' : 'acceptNote'}`)}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" disabled={isSaving} onClick={onCancel}>
          {t('dash-admin:payouts.cancel')}
        </Button>
        <Button
          type="submit"
          variant={action === 'rejected' ? 'danger' : 'primary'}
          disabled={isSaving || (needsReference && !reference.trim())}
        >
          {t(`dash-admin:payouts.${isSaving ? 'saving' : label}`)}
        </Button>
      </div>
    </form>
  );
}
