'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { getDoctorWorkplace, type DoctorVisit, type DoctorWorkplace } from '@pranora/api';
import { PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { demoWork } from '../../lib/demoWork';
import { CallRoom } from '../calls';
import { NoClinicNotice } from '../provider/NoClinicNotice';
import { PatientModal, type PatientVisit } from './PatientModal';

export interface DoctorPageContext {
  workplace: DoctorWorkplace;
  /** Midnight in Dhaka, where the clinics are. */
  today: Date;
  /** Goes up when a visit changes, so every list on the page loads again. */
  version: number;
  onChanged: () => void;
  onOpenPatient: (petId: string, visit?: PatientVisit) => void;
  onJoinCall: (visit: DoctorVisit) => void;
}

interface DoctorPageProps {
  title: string;
  text: string;
  /** Set when the page around it brings the h1. */
  hideHeading?: boolean;
  children: (context: DoctorPageContext) => React.ReactNode;
}

/** Finds the doctor's workplace, and shows a patient or a call opened from the lists inside. */
export function DoctorPage({ title, text, hideHeading = false, children }: DoctorPageProps) {
  const { user } = useSession();
  const [version, setVersion] = useState(0);
  const [patient, setPatient] = useState<{ petId: string; visit?: PatientVisit } | null>(null);
  const [call, setCall] = useState<DoctorVisit | null>(null);
  const today = useMemo(() => new Date(`${toDhakaDate(new Date())}T00:00:00+06:00`), []);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);
  const [workplace, , loadState] = useLiveData<DoctorWorkplace | null>(
    (client) => getDoctorWorkplace(client, user!.id, readBusinessChoice('clinic')),
    { empty: null, sample: () => demoWork().workplace }
  );

  // The call room brings its own h1
  if (call && workplace) {
    return <CallRoom target={{ bookingId: call.id }} onBack={() => setCall(null)} />;
  }

  return (
    <>
      {!hideHeading && <PageHeading title={title} text={text} />}
      <LoadGate state={loadState}>
        {workplace ? (
          children({
            workplace,
            today,
            version,
            onChanged: handleChanged,
            onOpenPatient: (petId, visit) => setPatient({ petId, visit }),
            onJoinCall: setCall,
          })
        ) : (
          <NoClinicNotice />
        )}
      </LoadGate>
      {patient && <PatientModal {...patient} onClose={() => setPatient(null)} />}
    </>
  );
}
