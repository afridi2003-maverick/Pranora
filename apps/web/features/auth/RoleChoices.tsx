'use client';

import React, { useId } from 'react';
import { SIGNUP_ROLES, type SignupRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { ROLE_ICONS } from '../../components/dashboard/roleIcons';

interface RoleChoicesProps {
  value: SignupRole[];
  onChange: (roles: SignupRole[]) => void;
}

/** "Choose your account type": one or several roles. Pet owner is part of every account, so it stays on. */
export function RoleChoices({ value, onChange }: RoleChoicesProps) {
  const { t } = useLocale();
  const hintId = useId();

  const toggle = (role: SignupRole) =>
    onChange(value.includes(role) ? value.filter((r) => r !== role) : [...value, role]);

  return (
    <fieldset aria-describedby={hintId}>
      <legend className="text-sm font-medium text-content-primary">
        {t('auth:signup.startLabel')}
      </legend>
      <p id={hintId} className="mt-1 text-sm text-content-secondary">
        {t('auth:signup.startHint')}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {(['consumer', ...SIGNUP_ROLES] as const).map((role) => {
          const Icon = ROLE_ICONS[role];
          const isOwner = role === 'consumer';
          const checked = isOwner || value.includes(role);
          return (
            <label
              key={role}
              className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3 py-2 text-base text-content-primary focus-within:ring-2 focus-within:ring-accent ${
                checked ? 'border-accent bg-app-tinted' : 'border-stroke-medium hover:bg-app-elevated'
              } ${isOwner ? '' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                name="roles"
                value={role}
                checked={checked}
                disabled={isOwner}
                onChange={() => !isOwner && toggle(role)}
                className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
              />
              <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span>{t(`dash-core:roles.${role}`)}</span>
            </label>
          );
        })}
      </div>
      {value.length > 0 && (
        <p role="status" className="mt-3 text-sm text-content-secondary">
          {t('auth:signup.startNote')}
        </p>
      )}
    </fieldset>
  );
}
