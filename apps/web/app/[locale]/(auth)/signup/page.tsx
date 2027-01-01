'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { signupRolePath, type AccountType } from '@pranora/api';
import { RoleChoices } from '../../../../features/auth/RoleChoices';
import { SignUpForm } from '../../../../features/auth/SignUpForm';
import { useSession } from '../../../../hooks/useSession';
import { afterSignInPath } from '../../../../lib/auth-redirect';

export default function SignUpPage() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const { isAuthenticated } = useSession();
  const [role, setRole] = useState<AccountType>('consumer');
  const [next, setNext] = useState<string>();

  useEffect(() => {
    setNext(new URLSearchParams(window.location.search).get('next') ?? undefined);
  }, []);

  /** A chosen work role still needs its details, so that comes before the page the visitor wanted. */
  const rolePath = signupRolePath(role);
  const continueTo = rolePath ? `/${locale}${rolePath}` : undefined;

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(continueTo ?? afterSignInPath(locale));
    }
  }, [isAuthenticated, continueTo, locale, router]);

  return (
    <SignUpForm
      title={t('auth:signup.title')}
      subtitle={t('auth:signup.subtitle')}
      notice={next ? t('auth:login.needed') : undefined}
      next={next}
      accountType={role}
      before={
        <div>
          <RoleChoices
            label={t('auth:signup.startLabel')}
            hint={t('auth:signup.startHint')}
            value={role}
            onChange={(chosen) => setRole(chosen ?? 'consumer')}
          />
          {rolePath && (
            <p role="status" className="mt-3 text-sm text-content-secondary">
              {t('auth:signup.startNote')}
            </p>
          )}
        </div>
      }
    />
  );
}
