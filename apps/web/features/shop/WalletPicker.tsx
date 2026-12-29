'use client';

import React, { useId } from 'react';
import { useLocale } from '@pranora/i18n';
import { CreditCard, Smartphone } from '@pranora/ui';
import { ONLINE_METHODS, type OnlineMethod } from '@pranora/validation';

interface WalletPickerProps {
  value: OnlineMethod;
  onChange: (method: OnlineMethod) => void;
}

/** bKash, Nagad, Rocket or a card. The payment itself happens on the gateway's page. */
export function WalletPicker({ value, onChange }: WalletPickerProps) {
  const { t } = useLocale();
  const name = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="text-base font-bold text-content-primary">{t('services:shop.payWith')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {ONLINE_METHODS.map((method) => {
          const Icon = method === 'card' ? CreditCard : Smartphone;
          return (
            <label
              key={method}
              className={`flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border bg-app-card px-3 text-base text-content-primary focus-within:ring-2 focus-within:ring-stroke-focus ${
                value === method ? 'border-stroke-active font-semibold' : 'border-stroke-subtle'
              }`}
            >
              <input
                type="radio"
                name={name}
                checked={value === method}
                onChange={() => onChange(method)}
                className="accent-primary"
              />
              <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              {t(`booking:payment.${method}`)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
