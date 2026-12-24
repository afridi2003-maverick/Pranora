'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import type { LiveState } from '../hooks/useLiveData';
import { SignInNotice } from './SignInNotice';

interface LoadGateProps {
  state: LiveState;
  children: React.ReactNode;
}

/** Shows a loading, sign-in or error message until the data is ready. */
export function LoadGate({ state, children }: LoadGateProps) {
  const { t } = useLocale();

  if (state.status === 'ready') return <>{children}</>;
  if (state.status === 'signedOut') return <SignInNotice />;

  if (state.status === 'error') {
    return (
      <Card className="p-8 text-center space-y-4">
        <p role="alert" className="text-sm text-content-primary">
          {t('common:load.failed')}
        </p>
        <Button variant="secondary" onClick={state.reload}>
          {t('common:load.retry')}
        </Button>
      </Card>
    );
  }

  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{t('common:load.loading')}</span>
      {[0, 1, 2].map((n) => (
        <div key={n} aria-hidden="true" className="h-24 rounded-2xl bg-app-elevated animate-pulse" />
      ))}
    </div>
  );
}
