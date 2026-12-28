'use client';

import React from 'react';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Input } from '@pranora/ui';
import type { GuestOrderProof } from '@pranora/validation';

interface EmailCheckProps {
  value: GuestOrderProof;
  onChange: (value: GuestOrderProof) => void;
  /** Seconds until another code can be sent. */
  wait: number;
  isBusy: boolean;
  onResend: () => void;
}

/** Asks a guest for the code that was sent to their email address. */
export function EmailCheck({ value, onChange, wait, isBusy, onResend }: EmailCheckProps) {
  const { t, locale } = useLocale();
  return (
    <div className="space-y-4">
      <p role="status" className="break-words text-base text-content-primary">
        {t('services:shop.guest.codeSent', { email: value.email })}
      </p>
      <Input
        inputMode="numeric"
        autoComplete="one-time-code"
        label={`${t('services:shop.guest.code')} *`}
        value={value.code}
        onChange={(e) => onChange({ ...value, code: toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6) })}
      />
      <p className="text-base text-content-secondary">{t('services:shop.guest.checkSpam')}</p>
      <Button type="button" variant="secondary" disabled={isBusy || wait > 0} onClick={onResend}>
        {wait > 0
          ? t('services:shop.guest.resendIn', { seconds: formatNumber(wait, locale) })
          : t('services:shop.guest.resend')}
      </Button>
    </div>
  );
}
