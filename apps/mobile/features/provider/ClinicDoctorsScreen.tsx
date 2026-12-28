import React, { useState } from 'react';
import {
  addClinicDoctor,
  findDoctorByNumber,
  getMyClinic,
  listClinicDoctors,
  removeClinicDoctor,
  type ClinicDoctor,
  type TypedSupabaseClient,
} from '@pranora/api';
import { pickLocale, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Dialog, Notice, Page, Txt } from '../payments/kit';
import { NoClinicNotice } from './NoClinicNotice';

interface Team {
  locationId: string;
  doctors: ClinicDoctor[];
}

/** The owner chooses which doctors work at their clinic. */
export function ClinicDoctorsScreen() {
  const { t, locale } = useLocale();
  const { supabase } = useSession();
  const [team, state] = useLiveData<Team | null>(
    async (client) => {
      const clinic = await getMyClinic(client);
      if (!clinic) return null;
      const locationId = clinic.location.id;
      return { locationId, doctors: await listClinicDoctors(client, locationId) };
    },
    { empty: null, sample: { locationId: '', doctors: [] } }
  );
  const [number, setNumber] = useState('');
  const [found, setFound] = useState<ClinicDoctor | null>(null);
  const [leaving, setLeaving] = useState<ClinicDoctor | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const text = (key: string, params?: Record<string, string>) => t(`dash-work:doctor.team.${key}`, params);
  const nameOf = (doctor: ClinicDoctor) =>
    pickLocale({ name_bn: doctor.nameBn, name_en: doctor.nameEn }, 'name', locale);

  const find = async () => {
    if (!supabase || !team) return;
    setBusy(true);
    setNotice(null);
    setFound(null);
    try {
      const doctor = await findDoctorByNumber(supabase, number);
      if (!doctor) setNotice(text('notFound'));
      else if (team.doctors.some((d) => d.id === doctor.id)) setNotice(text('already'));
      else setFound(doctor);
    } catch {
      setNotice(text('failed'));
    } finally {
      setBusy(false);
    }
  };

  const change = async (action: (client: TypedSupabaseClient) => Promise<void>, done: 'added' | 'removed') => {
    setBusy(true);
    setNotice(null);
    const { error } = await state.save(action, () => text('failed'));
    setBusy(false);
    setLeaving(null);
    setNotice(error ?? text(done));
    if (error || done === 'removed') return;
    setFound(null);
    setNumber('');
  };

  const details = (doctor: ClinicDoctor) => (
    <>
      <Txt size={16} bold>
        {nameOf(doctor)}
      </Txt>
      <Txt tone="textSecondary">
        {[doctor.bvcRegNo ?? text('noNumber'), doctor.specialization].filter(Boolean).join(' · ')}
      </Txt>
    </>
  );

  return (
    <LoadGate state={state}>
      <Page title={text('title')} subtitle={text('text')}>
        <Notice text={notice} />
        {!team ? (
          <NoClinicNotice />
        ) : (
          <>
            {team.doctors.length === 0 && (
              <Card>
                <Txt>{text('empty')}</Txt>
              </Card>
            )}
            {team.doctors.map((doctor) => (
              <Card key={doctor.id}>
                {details(doctor)}
                <Btn kind="secondary" label={text('remove')} disabled={busy} onPress={() => setLeaving(doctor)} />
              </Card>
            ))}
            <Card>
              <Txt size={16} bold>
                {text('addTitle')}
              </Txt>
              <AuthField
                label={text('number')}
                value={number}
                maxLength={40}
                onChangeText={(value) => {
                  setNumber(value);
                  setFound(null);
                }}
              />
              <Btn
                kind="secondary"
                label={text('find')}
                disabled={busy || !number.trim()}
                onPress={() => void find()}
              />
              {found && (
                <>
                  {details(found)}
                  <Txt tone="textSecondary">{text('access')}</Txt>
                  <Btn
                    label={text('add')}
                    disabled={busy}
                    onPress={() =>
                      void change((client) => addClinicDoctor(client, team.locationId, found.id), 'added')
                    }
                  />
                </>
              )}
            </Card>
            {leaving && (
              <Dialog title={text('removeTitle', { name: nameOf(leaving) })} onClose={() => setLeaving(null)}>
                <Txt>{text('removeText')}</Txt>
                <Btn
                  kind="danger"
                  label={text('remove')}
                  disabled={busy}
                  onPress={() =>
                    void change((client) => removeClinicDoctor(client, team.locationId, leaving.id), 'removed')
                  }
                />
                <Btn
                  kind="secondary"
                  label={t('dash-work:common.cancel')}
                  disabled={busy}
                  onPress={() => setLeaving(null)}
                />
              </Dialog>
            )}
          </>
        )}
      </Page>
    </LoadGate>
  );
}
