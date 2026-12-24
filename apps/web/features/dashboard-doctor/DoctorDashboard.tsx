'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { getDoctorWorkplace, type DoctorVisit, type DoctorWorkplace } from '@pranora/api';
import { DashboardSection } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { toDhakaDate } from '../../lib/booking';
import { VideoCallRoom } from '../calls';
import { NoClinicNotice } from '../provider/NoClinicNotice';
import { OnlineConsultList } from './OnlineConsultList';
import { PatientModal } from './PatientModal';
import { SAMPLE_WORKPLACE, sampleOnline, sampleRequests, sampleToday } from './sampleData';
import { VisitList } from './VisitList';

const DAY_MS = 24 * 60 * 60_000;

/**
 * Everything on the doctor dashboard below the page title. It has no shell, h1 or main
 * of its own: the page wraps it in DashboardShell and RoleGate.
 */
export function DoctorDashboard() {
  const { user } = useSession();
  const [workplace, , loadState] = useLiveData<DoctorWorkplace | null>(
    (client) => getDoctorWorkplace(client, user!.id),
    { empty: null, sample: SAMPLE_WORKPLACE }
  );

  return (
    <LoadGate state={loadState}>
      {workplace ? <DoctorSections workplace={workplace} /> : <NoClinicNotice />}
    </LoadGate>
  );
}

function DoctorSections({ workplace }: { workplace: DoctorWorkplace }) {
  const { t, isBangla } = useLocale();
  const [version, setVersion] = useState(0);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [call, setCall] = useState<DoctorVisit | null>(null);

  const today = useMemo(() => new Date(`${toDhakaDate(new Date())}T00:00:00+06:00`), []);
  const samples = useMemo(
    () => ({ today: sampleToday(), requests: sampleRequests(), online: sampleOnline() }),
    []
  );
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);
  const shared = {
    workplace,
    version,
    onChanged: handleChanged,
    onOpenPatient: setPatientId,
    onJoinCall: setCall,
  };

  if (call) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setCall(null)}>
          {t('dash-work:doctor.actions.backToVisits')}
        </Button>
        <VideoCallRoom
          bookingId={call.id}
          petName={call.petName ?? t('dash-work:doctor.unknownPet')}
          vetName={call.ownerName ?? ''}
          clinicName={isBangla ? workplace.nameBn : workplace.nameEn}
        />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <DashboardSection title={t('dash-work:doctor.requests')}>
        <VisitList
          {...shared}
          query={{ statuses: ['pending'] }}
          emptyText={t('dash-work:doctor.empty.requests')}
          sample={samples.requests}
        />
      </DashboardSection>

      <DashboardSection title={t('dash-work:doctor.today')}>
        <VisitList
          {...shared}
          showQueue
          query={{
            statuses: ['confirmed', 'in_progress', 'completed', 'no_show'],
            from: today.toISOString(),
            to: new Date(today.getTime() + DAY_MS).toISOString(),
            pageSize: 50,
          }}
          emptyText={t('dash-work:doctor.empty.today')}
          sample={samples.today}
        />
      </DashboardSection>

      <DashboardSection title={t('dash-work:doctor.online')}>
        <VisitList
          {...shared}
          query={{ statuses: ['confirmed', 'in_progress'], types: ['online'], from: today.toISOString() }}
          emptyText={t('dash-work:doctor.empty.online')}
          sample={samples.online}
        />
      </DashboardSection>

      {workplace.vetId && (
        <DashboardSection title={t('dash-work:doctor.consults')}>
          <OnlineConsultList vetId={workplace.vetId} />
        </DashboardSection>
      )}

      {patientId && <PatientModal petId={patientId} onClose={() => setPatientId(null)} />}
    </div>
  );
}
