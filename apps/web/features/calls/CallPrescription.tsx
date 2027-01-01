'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import {
  getPrescribingContext,
  type CallTarget,
  type PrescribingVet,
  type PrescriptionVisit,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoPrescribing } from '../../lib/demoWork';
import { PrescriptionEditor } from '../health/DigitalPrescriptionForm';
import { PrescriptionSummary } from '../health/PrescriptionSummary';

interface CallPrescriptionProps {
  target: CallTarget;
  /** The patient of this call has a prescription now. */
  onIssued: () => void;
}

/** Where the vet writes the prescription while the call goes on beside it. */
export function CallPrescription({ target, onIssued }: CallPrescriptionProps) {
  const { t, isBangla } = useLocale();
  const { user } = useSession();
  const consultationId = 'consultationId' in target ? target.consultationId : undefined;
  const visitId = 'consultationId' in target ? target.consultationId : target.bookingId;
  const [writeAnother, setWriteAnother] = useState(false);
  const [{ vet, visit }, , loadState] = useLiveData<{
    vet: PrescribingVet | null;
    visit?: PrescriptionVisit;
  }>(
    async (client) => {
      const context = await getPrescribingContext(client, user!.id, consultationId);
      const found = context.visits.find((row) => row.bookingId === visitId);
      if (found?.issued?.length) onIssued();
      return { vet: context.vet, visit: found };
    },
    {
      empty: { vet: null },
      sample: () => {
        const context = demoPrescribing(consultationId);
        const found = context.visits.find((row) => row.bookingId === visitId);
        if (found?.issued?.length) onIssued();
        return { vet: context.vet, visit: found };
      },
    }
  );

  return (
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold text-content-primary break-words">
        {visit
          ? t('dash-work:doctor.callPrescription.panel', { name: visit.petName })
          : t('dash-work:doctor.callPrescription.title')}
      </h2>
      <LoadGate state={loadState}>
        {!vet || !visit ? (
          <p className="text-base text-content-secondary">
            {t(vet ? 'health:prescription.noVisits' : 'health:prescription.vetOnlyNotice')}
          </p>
        ) : visit.issued?.length && !writeAnother ? (
          <div className="space-y-3">
            <p className="text-base text-content-primary">
              {t('dash-work:doctor.callPrescription.again')}
            </p>
            {visit.issued.map((record) => (
              <PrescriptionSummary key={record.id} record={record} />
            ))}
            <Button variant="secondary" onClick={() => setWriteAnother(true)}>
              {t('dash-work:doctor.callPrescription.another')}
            </Button>
          </div>
        ) : (
          <PrescriptionEditor
            patient={visit}
            vet={vet}
            isBangla={isBangla}
            inCall
            onIssued={onIssued}
          />
        )}
      </LoadGate>
    </section>
  );
}
