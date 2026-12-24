'use client';

import React, { useCallback, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

export interface RescuerPageContext {
  /** Goes up when a case changes, so every list on the page loads again. */
  version: number;
  onChanged: () => void;
}

interface RescuerPageProps {
  title: string;
  text: string;
  children: (context: RescuerPageContext) => React.ReactNode;
}

/** Only verified rescuers get the lists inside; others read what their request is waiting for. */
export function RescuerPage({ title, text, children }: RescuerPageProps) {
  const { t } = useLocale();
  const { roles, isLive, isDemo } = useSession();
  const [version, setVersion] = useState(0);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);
  // Signing in and loading are covered by LoadGate; roles are ready by the time it opens.
  const [, , loadState] = useLiveData<null>(async () => null, {
    empty: null,
    sample: null,
  });
  const status = isLive || isDemo ? roles.find((r) => r.role === 'rescuer')?.status : 'verified';

  return (
    <>
      <PageHeading title={title} text={text} />
      <LoadGate state={loadState}>
        {status === 'verified' ? (
          children({ version, onChanged: handleChanged })
        ) : (
          <EmptyState
            title={t(`dash-work:rescuer.role.${status ?? 'none'}.title`)}
            text={t(`dash-work:rescuer.role.${status ?? 'none'}.text`)}
          />
        )}
      </LoadGate>
    </>
  );
}
