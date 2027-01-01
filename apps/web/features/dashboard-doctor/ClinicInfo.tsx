'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';
import { getWorkplaceContact, type DoctorWorkplace, type WorkplaceContact } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { demoWork } from '../../lib/demoWork';
import { NoClinicNotice } from '../provider/NoClinicNotice';

/** The clinic patients come to: its name, address and phone, as pet owners see them. */
export function ClinicInfo({ workplace }: { workplace: DoctorWorkplace }) {
  const { t, locale, isBangla } = useLocale();
  const { locationId } = workplace;
  const [clinic, , loadState] = useLiveData<WorkplaceContact | null>(
    async (client) => (locationId ? getWorkplaceContact(client, locationId) : null),
    {
      empty: null,
      sample: () => {
        const { clinic, setup } = demoWork();
        return {
          nameEn: clinic.location.name_en ?? '',
          nameBn: clinic.location.name_bn ?? '',
          addressEn: setup.contact.address_en ?? null,
          addressBn: setup.contact.address_bn ?? null,
          phone: setup.contact.phone ?? null,
        };
      },
      deps: [locationId],
    }
  );

  return (
    <LoadGate state={loadState}>
      {!clinic ? (
        <NoClinicNotice />
      ) : (
        <Card className="flex flex-wrap items-start justify-between gap-4 border-stroke-subtle p-4">
          <div className="min-w-0 space-y-1 text-base">
            <h2 className="break-words text-lg font-bold text-content-primary">
              {isBangla ? clinic.nameBn : clinic.nameEn}
            </h2>
            <p className="break-words text-content-primary">
              {(isBangla ? clinic.addressBn : clinic.addressEn) ||
                t('dash-work:doctor.offlinePage.noAddress')}
            </p>
            <p className="text-content-secondary">
              {clinic.phone || t('dash-work:doctor.offlinePage.noPhone')}
            </p>
          </div>
          {workplace.ownedProviderId && (
            <Link
              href={`/${locale}/dashboard/doctor/profile?section=clinic`}
              className="inline-flex min-h-[48px] items-center text-base font-semibold text-accent underline-offset-4 hover:underline"
            >
              {t('dash-work:doctor.offlinePage.edit')}
            </Link>
          )}
        </Card>
      )}
    </LoadGate>
  );
}
