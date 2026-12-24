'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Eye, EyeOff, Lock } from '@pranora/ui';

interface PasswordFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete: 'new-password' | 'current-password';
}

export function PasswordField({ id, label, placeholder, value, onChange, error, autoComplete }: PasswordFieldProps) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);

  return (
    <div className="w-full flex flex-col gap-1.5 text-left">
      <label htmlFor={id} className="text-sm font-medium text-content-primary">
        {label} <span className="text-emergency-600 dark:text-red-400">*</span>
      </label>
      <div className="relative flex items-center">
        <span className="absolute left-3.5 text-content-secondary pointer-events-none">
          <Lock className="w-4 h-4" />
        </span>
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          className={`w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-md text-base bg-app-card text-content-primary border transition-colors duration-150
            placeholder:text-content-disabled focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent
            ${error ? 'border-emergency-500 ring-1 ring-emergency-500' : 'border-stroke-subtle hover:border-stroke-medium'}
          `}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? t('auth:signup.hidePassword') : t('auth:signup.showPassword')}
          className="absolute right-3 p-1 text-content-secondary hover:text-content-primary transition-colors cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error && <p className="text-xs text-emergency-600 dark:text-emergency-500 font-medium">{error}</p>}
    </div>
  );
}
