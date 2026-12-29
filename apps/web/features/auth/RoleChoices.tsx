'use client';

import React, { useEffect, useId, useState } from 'react';
import { SIGNIN_ROLES, type SigninRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { LayoutDashboard } from '@pranora/ui';
import { ROLE_ICONS } from '../../components/dashboard/roleIcons';

interface RoleChoicesProps {
  label: string;
  hint: string;
  /** Null is the dashboard used last, which only sign in offers. */
  value: SigninRole | null;
  onChange: (role: SigninRole | null) => void;
  offerLast?: boolean;
}

/** The account type at sign up and sign in. Only one can be chosen. */
export function RoleChoices({ label, hint, value, onChange, offerLast = false }: RoleChoicesProps) {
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
        {[...(offerLast ? [null] : []), ...SIGNIN_ROLES].map((role) => {
          const Icon = role ? ROLE_ICONS[role] : LayoutDashboard;
          const checked = value === role;
          return (
            <label
              key={role ?? 'last'}
              className={`flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-base text-content-primary focus-within:ring-2 focus-within:ring-accent sm:gap-3 ${
                checked ? 'border-accent bg-app-tinted' : 'border-stroke-medium hover:bg-app-elevated'
              } ${role ? '' : 'col-span-2'}`}
            >
              <input
                type="radio"
                name={`${id}-role`}
                value={role ?? ''}
                checked={checked}
                onChange={() => onChange(role)}
                className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
              />
              <Icon className="hidden h-5 w-5 shrink-0 text-accent sm:block" aria-hidden="true" />
              <span className="min-w-0">{t(role ? `dash-core:roles.${role}` : 'auth:login.roleLast')}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
