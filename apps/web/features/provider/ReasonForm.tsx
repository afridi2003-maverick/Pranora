'use client';

import React, { useState } from 'react';
import { Button, Textarea } from '@pranora/ui';

interface ReasonFormProps {
  label: string;
  placeholder?: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}

/**
 * Asks why something is cancelled or declined. Give it `key={item.id}` and render it only while its
 * dialog is open, so a reason written for one person is never sent to the next.
 */
export function ReasonForm({
  label,
  placeholder,
  confirmLabel,
  cancelLabel,
  busy,
  onSubmit,
  onCancel,
}: ReasonFormProps) {
  const [reason, setReason] = useState('');
  const text = reason.trim();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (text) onSubmit(text);
      }}
    >
      <Textarea
        label={label}
        placeholder={placeholder}
        required
        maxLength={300}
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="submit" variant="danger" disabled={busy || !text}>
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}
