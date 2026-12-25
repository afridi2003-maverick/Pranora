'use client';

import React, { useState } from 'react';
import { formatCurrency, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Input, Modal, Textarea } from '@pranora/ui';
import { requestPayoutSchema, type RequestPayoutInput } from '@pranora/validation';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { SelectField } from './SelectField';

export const MIN_PAYOUT = 500;
const METHODS = ['bkash', 'nagad', 'bank_transfer'] as const;
const FormSchema = requestPayoutSchema.omit({ providerId: true });
type Field = 'amount' | 'accountNumber' | 'bankName';

interface PayoutFormProps {
  available: number;
  onSend: (request: Omit<RequestPayoutInput, 'providerId'>) => Promise<void>;
  onClose: () => void;
}

/** Asks for a withdrawal. The database checks the balance again. */
export function PayoutForm({ available, onSend, onClose }: PayoutFormProps) {
  const { t, locale } = useLocale();
  const [values, setValues] = useState({
    amount: '',
    method: 'bkash' as (typeof METHODS)[number],
    accountNumber: '',
    bankName: '',
    branchName: '',
    notes: '',
  });
  const [invalid, setInvalid] = useState<Field[]>([]);
  const formRef = useFocusFirstError<HTMLFormElement>(invalid);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const isBank = values.method === 'bank_transfer';
  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = FormSchema.safeParse({
      amount: Number(toAsciiDigits(values.amount.trim())),
      method: values.method,
      accountDetails: {
        accountNumber: toAsciiDigits(values.accountNumber.trim()),
        bankName: isBank ? values.bankName.trim() : undefined,
        branchName: isBank ? values.branchName.trim() || undefined : undefined,
      },
      notes: values.notes.trim() || undefined,
    });
    const problems: Field[] = result.success
      ? []
      : result.error.issues.map((issue) =>
          issue.path[0] === 'amount' ? 'amount' : 'accountNumber'
        );
    if (result.success && result.data.amount > available) problems.push('amount');
    if (isBank && !values.bankName.trim()) problems.push('bankName');
    setInvalid(problems);
    if (!result.success || problems.length > 0) return;

    setFailed(false);
    setSending(true);
    try {
      await onSend(result.data);
    } catch {
      setFailed(true);
      setSending(false);
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={t('dash-work:payouts.request')}>
      <form ref={formRef} className="space-y-4" noValidate onSubmit={submit}>
        <p className="text-base text-content-secondary">
          {t('dash-work:payouts.available')}: {formatCurrency(available, locale)}
        </p>
        <Input
          label={t('dash-work:payouts.amount')}
          inputMode="decimal"
          value={values.amount}
          onChange={(e) => set({ amount: e.target.value })}
          error={
            invalid.includes('amount')
              ? t('dash-work:payouts.badAmount', {
                  min: formatCurrency(MIN_PAYOUT, locale),
                  max: formatCurrency(available, locale),
                })
              : undefined
          }
        />
        <SelectField
          label={t('dash-work:payouts.method')}
          value={values.method}
          onChange={(method) => set({ method })}
          options={METHODS.map((value) => ({
            value,
            label: t(`dash-work:payouts.methods.${value}`),
          }))}
        />
        <Input
          label={t(`dash-work:payouts.${isBank ? 'bankAccount' : 'wallet'}`)}
          inputMode="numeric"
          value={values.accountNumber}
          onChange={(e) => set({ accountNumber: e.target.value })}
          error={invalid.includes('accountNumber') ? t('dash-work:payouts.needAccount') : undefined}
        />
        {isBank && (
          <>
            <Input
              label={t('dash-work:payouts.bankName')}
              value={values.bankName}
              onChange={(e) => set({ bankName: e.target.value })}
              error={invalid.includes('bankName') ? t('dash-work:payouts.needBank') : undefined}
            />
            <Input
              label={t('dash-work:payouts.branch')}
              value={values.branchName}
              onChange={(e) => set({ branchName: e.target.value })}
            />
          </>
        )}
        <Textarea
          label={t('dash-work:payouts.note')}
          rows={2}
          maxLength={500}
          value={values.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
        {failed && (
          <p role="alert" className="text-base text-danger">
            {t('dash-work:common.failed')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={sending} onClick={onClose}>
            {t('dash-work:common.cancel')}
          </Button>
          <Button type="submit" disabled={sending}>
            {t(`dash-work:payouts.${sending ? 'sending' : 'send'}`)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
