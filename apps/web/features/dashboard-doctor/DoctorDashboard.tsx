'use client';

import React, { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { getDoctorWorkplace, type DoctorVisit, type DoctorWorkplace } from '@pranora/api';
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
  const { t, locale, isBangla } = useLocale();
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

  const links = [
    // The clinic-wide booking list and the earnings belong to the clinic's owner.
    ...(workplace.ownedProviderId
      ? [
          { href: 'bookings', key: 'bookings' },
          { href: 'payouts', key: 'earnings' },
        ]
      : []),
    ...(workplace.locationId ? [{ href: 'schedule', key: 'schedule' }] : []),
    ...(workplace.vetId ? [{ href: 'prescription', key: 'prescription' }] : []),
  ];

  return (
    <div className="space-y-10">
      <Section id="doctor-requests" title={t('dash-work:doctor.requests')}>
        <VisitList
          {...shared}
          query={{ statuses: ['pending'] }}
          emptyText={t('dash-work:doctor.empty.requests')}
          sample={samples.requests}
        />
      </Section>

      <Section id="doctor-today" title={t('dash-work:doctor.today')}>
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
      </Section>

      <Section id="doctor-online" title={t('dash-work:doctor.online')}>
        <VisitList
          {...shared}
          query={{ statuses: ['confirmed', 'in_progress'], types: ['online'], from: today.toISOString() }}
          emptyText={t('dash-work:doctor.empty.online')}
          sample={samples.online}
        />
      </Section>

      {workplace.vetId && (
        <Section id="doctor-consults" title={t('dash-work:doctor.consults')}>
          <OnlineConsultList vetId={workplace.vetId} />
        </Section>
      )}

      {links.length > 0 && (
        <Section id="doctor-more" title={t('dash-work:doctor.more')}>
          <ul className="grid sm:grid-cols-2 gap-3">
            {links.map(({ href, key }) => (
              <li key={key}>
                <Link
                  href={`/${locale}/provider/${href}`}
                  className="flex items-center min-h-[56px] px-5 rounded-2xl border border-stroke-subtle bg-app-card text-content-primary font-semibold hover:bg-app-tinted"
                >
                  {t(`dash-work:doctor.links.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {patientId && <PatientModal petId={patientId} onClose={() => setPatientId(null)} />}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="text-xl font-bold text-content-primary">
        {title}
      </h2>
      {children}
    </section>
  );
}
