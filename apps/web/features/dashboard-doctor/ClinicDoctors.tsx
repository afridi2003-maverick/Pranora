'use client';

import React, { useState } from 'react';
import {
  addClinicDoctor,
  findDoctorByNumber,
  listClinicDoctors,
  removeClinicDoctor,
  type ClinicDoctor,
} from '@pranora/api';
import { pickLocale, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal, Input } from '@pranora/ui';
import { DashboardSection, EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';
import { DoctorPage } from './DoctorPage';

/** The owner chooses which doctors work at their clinic. */
export function ClinicDoctors({ inDetails = false }: { inDetails?: boolean }) {
  const { t } = useLocale();
  return (
    <DoctorPage
      title={t('dash-work:doctor.team.title')}
      text={t('dash-work:doctor.team.text')}
      hideHeading={inDetails}
    >
      {({ workplace }) =>
        workplace.ownedProviderId && workplace.locationId ? (
          <DoctorTeam locationId={workplace.locationId} />
        ) : (
          <EmptyState title={t('dash-work:doctor.team.ownerOnly')} />
        )
      }
    </DoctorPage>
  );
}

function DoctorTeam({ locationId }: { locationId: string }) {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [doctors, , loadState] = useLiveData<ClinicDoctor[]>(
    (client) => listClinicDoctors(client, locationId),
    { empty: [], sample: () => [...demoWork().doctors], deps: [locationId] }
  );
  const [number, setNumber] = useState('');
  const [found, setFound] = useState<ClinicDoctor | null>(null);
  const [problem, setProblem] = useState<'notFound' | 'already' | 'failed' | null>(null);
  const [leaving, setLeaving] = useState<ClinicDoctor | null>(null);
  const [busy, setBusy] = useState(false);

  const nameOf = (doctor: ClinicDoctor) =>
    pickLocale({ name_bn: doctor.nameBn, name_en: doctor.nameEn }, 'name', locale);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  }

  const find = (event: React.FormEvent) => {
    event.preventDefault();
    const wanted = number.trim();
    if (!wanted) return;
    void run(async () => {
      setFound(null);
      const doctor = isLive
        ? await findDoctorByNumber(supabase, wanted)
        : ([demoWork().vetProfile].find((d) => d.bvcRegNo === wanted.toUpperCase()) ?? null);
      if (!doctor) setProblem('notFound');
      else if (doctors.some((d) => d.id === doctor.id)) setProblem('already');
      else setFound(doctor);
    });
  };

  const add = (doctor: ClinicDoctor) =>
    run(async () => {
      if (isLive) await addClinicDoctor(supabase, locationId, doctor.id);
      else demoWork().doctors.push(doctor);
      setFound(null);
      setNumber('');
      showToast({ type: 'success', message: t('dash-work:doctor.team.added') });
      loadState.reload();
    });

  const remove = (doctor: ClinicDoctor) =>
    run(async () => {
      try {
        if (isLive) await removeClinicDoctor(supabase, locationId, doctor.id);
        else {
          const list = demoWork().doctors;
          list.splice(list.findIndex((d) => d.id === doctor.id), 1);
        }
        showToast({ type: 'success', message: t('dash-work:doctor.team.removed') });
        loadState.reload();
      } finally {
        setLeaving(null);
      }
    });

  const details = (doctor: ClinicDoctor) => (
    <div className="min-w-0">
      <p className="text-base font-semibold text-content-primary break-words">{nameOf(doctor)}</p>
      <p className="text-sm text-content-secondary break-words">
        {[doctor.bvcRegNo ?? t('dash-work:doctor.team.noNumber'), doctor.specialization]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      <LoadGate state={loadState}>
        {doctors.length === 0 ? (
          <EmptyState title={t('dash-work:doctor.team.empty')} />
        ) : (
          <ul className="space-y-3">
            {doctors.map((doctor) => (
              <li key={doctor.id}>
                <Card className="p-4 border-stroke-subtle flex flex-wrap items-center justify-between gap-3">
                  {details(doctor)}
                  <Button
                    variant="ghost"
                    disabled={busy}
                    aria-label={`${t('dash-work:doctor.team.remove')}: ${nameOf(doctor)}`}
                    onClick={() => setLeaving(doctor)}
                  >
                    {t('dash-work:doctor.team.remove')}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>

      <DashboardSection title={t('dash-work:doctor.team.addTitle')}>
        <Card className="p-4 border-stroke-subtle space-y-4">
          <form className="space-y-4" onSubmit={find}>
            <Input
              label={t('dash-work:doctor.team.number')}
              value={number}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => {
                setNumber(e.target.value);
                setFound(null);
                setProblem(null);
              }}
            />
            <Button type="submit" variant="secondary" disabled={busy || !number.trim()}>
              {t('dash-work:doctor.team.find')}
            </Button>
          </form>
          {problem && (
            <p role="alert" className="text-base text-danger">
              {t(`dash-work:doctor.team.${problem}`)}
            </p>
          )}
          {found && (
            <div className="rounded-xl bg-app-elevated p-4 space-y-3">
              {details(found)}
              <p className="text-sm text-content-secondary">{t('dash-work:doctor.team.access')}</p>
              <Button disabled={busy} onClick={() => add(found)}>
                {t('dash-work:doctor.team.add')}
              </Button>
            </div>
          )}
        </Card>
      </DashboardSection>

      {leaving && (
        <ConfirmModal
          isOpen
          loading={busy}
          onClose={() => setLeaving(null)}
          onConfirm={() => remove(leaving)}
          title={t('dash-work:doctor.team.removeTitle', { name: nameOf(leaving) })}
          message={t('dash-work:doctor.team.removeText')}
          confirmLabel={t('dash-work:doctor.team.remove')}
          cancelLabel={t('dash-work:common.cancel')}
        />
      )}
    </div>
  );
}
