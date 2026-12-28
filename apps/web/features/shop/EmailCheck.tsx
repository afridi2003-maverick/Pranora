'use client';

import React, { useEffect, useState } from 'react';
import { GUEST_ORDER_MESSAGES, GuestOrderError, sendGuestOrderCode } from '@pranora/api';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Input } from '@pranora/ui';
import { GuestOrderProofSchema, type GuestOrderProof } from '@pranora/validation';

const RESEND_SECONDS = 60;

interface EmailCheckProps {
  value: GuestOrderProof;
  onChange: (value: GuestOrderProof) => void;
}

/** Asks a guest for an email address and the code that was sent to it. */
export function EmailCheck({ value, onChange }: EmailCheckProps) {
  const { t, locale } = useLocale();
  const [isSending, setIsSending] = useState(false);
  const [wait, setWait] = useState(0);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    const email = GuestOrderProofSchema.shape.email.safeParse(value.email);
    if (!email.success) {
      setProblem(t('services:shop.guest.emailNeeded'));
      return;
    }
    setProblem(undefined);
    setIsSending(true);
    try {
      const token = await sendGuestOrderCode(email.data, locale);
      onChange({ email: email.data, code: '', token });
      setWait(RESEND_SECONDS);
    } catch (err) {
      setProblem(t(GUEST_ORDER_MESSAGES[err instanceof GuestOrderError ? err.code : 'failed']));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-3">
      <Input
        type="email"
        autoComplete="email"
        label={`${t('services:shop.guest.email')} *`}
        value={value.email}
        // A code belongs to one address
        onChange={(e) => onChange({ email: e.target.value, code: '', token: '' })}
        placeholder="name@example.com"
        error={problem}
      />
      <p className="text-base text-content-secondary">{t('services:shop.guest.emailWhy')}</p>
      <Button type="button" variant="secondary" disabled={isSending || wait > 0} onClick={send}>
        {wait > 0
          ? t('services:shop.guest.resendIn', { seconds: formatNumber(wait, locale) })
          : t(`services:shop.guest.${value.token ? 'resend' : 'sendCode'}`)}
      </Button>
      {value.token && (
        <>
          <p role="status" className="text-base text-content-primary">
            {t('services:shop.guest.codeSent', { email: value.email })}
          </p>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            label={`${t('services:shop.guest.code')} *`}
            value={value.code}
            onChange={(e) =>
              onChange({ ...value, code: toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6) })
            }
          />
        </>
      )}
    </div>
  );
}
