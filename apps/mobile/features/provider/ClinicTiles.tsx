import React from 'react';
import { useLocale } from '@pranora/i18n';
import { AppSection } from '../../components/ui';
import { useSession } from '../../hooks/useSession';
import { AdminTiles } from '../dashboard/AdminTiles';
import { CLINIC, PAYOUTS, PROFILE } from '../layout/account-menu';

/** The other pages of a clinic, the same as in the website's menu. */
export function ClinicTiles({ without }: { without?: string }) {
  const { t } = useLocale();
  const { roles } = useSession();
  // Approved vets have a profile of their own, also without a clinic
  const isVet = roles.some((r) => r.role === 'vet' && r.status === 'verified');
  const pages = [...CLINIC, ...(isVet ? [PROFILE] : []), PAYOUTS];
  return (
    <AppSection title={t('dash-core:groups.clinic')}>
      <AdminTiles pages={pages.filter(({ route }) => route !== without)} />
    </AppSection>
  );
}
