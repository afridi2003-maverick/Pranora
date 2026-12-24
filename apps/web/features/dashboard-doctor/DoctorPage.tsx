'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { getDoctorWorkplace, type DoctorVisit, type DoctorWorkplace } from '@pranora/api';
import { PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { toDhakaDate } from '../../lib/booking';
import { demoWork } from '../../lib/demoWork';
import { VideoCallRoom } from '../calls';
import { NoClinicNotice } from '../provider/NoClinicNotice';
import { PatientModal } from './PatientModal';

export interface DoctorPageContext {
  workplace: DoctorWorkplace;
  /** Midnight in Dhaka, where the clinics are. */
  today: Date;
  /** Goes up when a visit changes, so every list on the page loads again. */
  version: number;
  onChanged: () => void;
  onOpenPatient: (petId: string) => void;
  onJoinCall: (visit: DoctorVisit) => void;
}

interface DoctorPageProps {
  title: string;
  text: string;
  children: (context: DoctorPageContext) => React.ReactNode;
}

/** Finds the doctor's workplace, and shows a patient or a call opened from the lists inside. */
export function DoctorPage({ title, text, children }: DoctorPageProps) {
  const { t, isBangla } = useLocale();
  const { user, isDemo } = useSession();
  const [version, setVersion] = useState(0);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [call, setCall] = useState<DoctorVisit | null>(null);
  const today = useMemo(() => new Date(`${toDhakaDate(new Date())}T00:00:00+06:00`), []);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);
  const [workplace, , loadState] = useLiveData<DoctorWorkplace | null>(
    (client) => getDoctorWorkplace(client, user!.id),
    { empty: null, sample: () => demoWork().workplace }
  );

  // The call room brings its own h1
  if (call && workplace) {
    return (
      <>
        <Button variant="secondary" onClick={() => setCall(null)}>
          {t('dash-work:doctor.actions.backToVisits')}
        </Button>
        <VideoCallRoom
          bookingId={call.id}
          petName={call.petName ?? t('dash-work:doctor.unknownPet')}
          vetName={call.ownerName ?? ''}
          clinicName={isBangla ? workplace.nameBn : workplace.nameEn}
          isDemo={isDemo}
        />
      </>
    );
  }

  return (
    <>
      <PageHeading title={title} text={text} />
      <LoadGate state={loadState}>
        {workplace ? (
          children({
            workplace,
            today,
            version,
            onChanged: handleChanged,
            onOpenPatient: setPatientId,
            onJoinCall: setCall,
          })
        ) : (
          <NoClinicNotice />
        )}
      </LoadGate>
      {patientId && <PatientModal petId={patientId} onClose={() => setPatientId(null)} />}
    </>
  );
}
