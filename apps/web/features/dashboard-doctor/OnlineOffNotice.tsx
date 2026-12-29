'use client';

import React from 'react';
import Link from 'next/link';
import { getMyVetProfile, type MyVetProfile } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';

/** Says why pet owners cannot find this vet in the online list. Nothing when they can. */
export function OnlineOffNotice() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [profile, , { status }] = useLiveData<MyVetProfile | null>(
    (client) => getMyVetProfile(client, user!.id),
    { empty: null, sample: () => demoWork().vetProfile }
  );
  // The same conditions as listOnlineConsultVets
  if (status !== 'ready' || (profile?.onlineConsult && profile.consultationFee !== null)) return null;

  return (
    <Card className="mb-4 space-y-3 border-stroke-subtle p-4">
      <p className="text-base text-content-primary">
        {t(profile ? 'dash-work:doctor.onlinePage.off' : 'dash-work:doctor.profile.none')}
      </p>
      {profile && (
        <Link
          href={`/${locale}/dashboard/doctor/profile`}
          className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-btn-primary px-6 font-medium text-btn-primary-text hover:opacity-90"
        >
          {t('dash-work:doctor.onlinePage.turnOn')}
        </Link>
      )}
    </Card>
  );
}
