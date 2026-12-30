import React, { useCallback, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { AppStateView } from '../../components/ui';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Page } from '../payments/kit';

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
  const { supabase, roles } = useSession();
  const [version, setVersion] = useState(0);
  const onChanged = useCallback(() => setVersion((n) => n + 1), []);
  // Signing in and loading are covered by LoadGate; roles are ready by the time it opens
  const [, state] = useLiveData<null>(async () => null, { empty: null, sample: null });
  const status = supabase ? roles.find((r) => r.role === 'rescuer')?.status : 'verified';

  return (
    <Page title={title} subtitle={text}>
      <LoadGate state={state}>
        {status === 'verified' ? (
          children({ version, onChanged })
        ) : (
          <AppStateView
            title={t(`dash-work:rescuer.role.${status ?? 'none'}.title`)}
            description={t(`dash-work:rescuer.role.${status ?? 'none'}.text`)}
          />
        )}
      </LoadGate>
    </Page>
  );
}
