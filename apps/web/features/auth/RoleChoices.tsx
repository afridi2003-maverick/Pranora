'use client';

import React, { useEffect, useId, useState } from 'react';
import { ACCOUNT_TYPES, type AccountType } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { ROLE_ICONS } from '../../components/dashboard/roleIcons';

interface RoleChoicesProps {
  label: string;
  hint: string;
  value: AccountType;
  onChange: (role: AccountType) => void;
}

/** The account type at sign up. Only one can be chosen. */
export function RoleChoices({ label, hint, value, onChange }: RoleChoicesProps) {
  const { t } = useLocale();
  const id = useId();
  /** A role picked before the page has started would be lost, so the choice opens after that. */
  const [isReady, setIsReady] = useState(false);
  useEffect(() => setIsReady(true), []);

  return (
    <fieldset disabled={!isReady} aria-describedby={`${id}-hint`}>
      <legend className="text-sm font-medium text-content-primary">{label}</legend>
      <p id={`${id}-hint`} className="mt-1 text-sm text-content-secondary">
        {hint}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {ACCOUNT_TYPES.map((role) => {
          const Icon = ROLE_ICONS[role];
          const checked = value === role;
          return (
            <label
              key={role}
              className={`flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-base text-content-primary focus-within:ring-2 focus-within:ring-accent sm:gap-3 ${
                checked ? 'border-accent bg-app-tinted' : 'border-stroke-medium hover:bg-app-elevated'
              }`}
            >
              <input
                type="radio"
                name={`${id}-role`}
                value={role}
                checked={checked}
                onChange={() => onChange(role)}
                className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
              />
              <Icon className="hidden h-5 w-5 shrink-0 text-accent sm:block" aria-hidden="true" />
              <span className="min-w-0">{t(`dash-core:roles.${role}`)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
