'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Input, Textarea } from '@pranora/ui';

export type PayoutAction = 'completed' | 'rejected';

interface PayoutFormProps {
  processing: boolean;
  onCancel: () => void;
  onAction: (action: PayoutAction, reference: string, adminNote: string) => void;
}

/** Starts empty for every payout, so one payout's reference is never saved on another. */
export function PayoutForm({ processing, onCancel, onAction }: PayoutFormProps) {
  const { t, isBangla } = useLocale();
  const [reference, setReference] = useState('');
  const [adminNote, setAdminNote] = useState('');

  return (
    <>
      <div>
        <label
          htmlFor="payouts-1"
          className="mb-1 block text-sm font-semibold text-content-primary"
        >
          {isBangla
            ? 'ব্যাংক / বিকাশ লেনদেন রেফারেন্স *'
            : 'Transaction Reference / Txn ID *'}
        </label>
        <Input
          id="payouts-1"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="e.g. BK-TRN-998811 or BEFTN-12345"
          className="w-full"
        />
      </div>

      <div>
        <label
          htmlFor="payouts-2"
          className="mb-1 block text-sm font-semibold text-content-primary"
        >
          {isBangla ? 'নোট' : 'Admin Note'}
        </label>
        <Textarea
          id="payouts-2"
          value={adminNote}
          onChange={(e) => setAdminNote(e.target.value)}
          placeholder="Disbursed via online portal..."
          rows={2}
          className="w-full"
        />
      </div>

      <p className="text-sm text-content-secondary">{t('dash-admin:payouts.emailNote')}</p>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="ghost" disabled={processing} onClick={onCancel}>
          {isBangla ? 'বাতিল' : 'Cancel'}
        </Button>
        <Button
          variant="danger"
          disabled={processing}
          onClick={() => onAction('rejected', reference.trim(), adminNote.trim())}
        >
          {isBangla ? 'প্রত্যাখ্যান' : 'Reject'}
        </Button>
        <Button
          variant="primary"
          disabled={processing || !reference.trim()}
          onClick={() => onAction('completed', reference.trim(), adminNote.trim())}
        >
          {processing
            ? isBangla
              ? 'প্রসেসিং...'
              : 'Processing...'
            : isBangla
              ? 'সম্পন্ন করুন'
              : 'Mark completed'}
        </Button>
      </div>
    </>
  );
}
