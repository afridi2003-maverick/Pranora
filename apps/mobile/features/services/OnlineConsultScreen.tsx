import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  canCancelConsult,
  cancelOnlineConsultation,
  createOnlineConsultation,
  getMyOnlineConsultations,
  listOnlineConsultVets,
  type OnlineConsultation,
  type OnlineConsultMode,
  type OnlineVetOption,
} from '@pranora/api';
import { dhakaDay, formatCurrency, formatDateTime, toAsciiDigits, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Choices, Dialog, Notice, Page, StatusTag, Txt } from '../payments/kit';
import { PetPicker } from '../pets/PetPicker';

interface ConsultData {
  vets: OnlineVetOption[];
  consults: OnlineConsultation[];
}

const EMPTY: ConsultData = { vets: [], consults: [] };

/** Request an online consultation, and see or cancel the ones already asked for. */
export function OnlineConsultScreen() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets();
  const [{ vets, consults }, state] = useLiveData<ConsultData>(
    async (client) => {
      const [vets, consults] = await Promise.all([
        listOnlineConsultVets(client),
        getMyOnlineConsultations(client),
      ]);
      return { vets, consults };
    },
    { empty: EMPTY, sample: EMPTY }
  );
  const [vetId, setVetId] = useState('');
  const [mode, setMode] = useState<OnlineConsultMode>('video');
  const [complaint, setComplaint] = useState('');
  const [day, setDay] = useState(() => dhakaDay(1));
  const [time, setTime] = useState('10:00');
  const [invalid, setInvalid] = useState<'complaint' | 'time' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<OnlineConsultation | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const text = (key: string) => t(`booking:consult.${key}`);
  const vet = vets.find((v) => v.vetId === vetId) ?? vets[0];
  const vetName = (v: OnlineVetOption) => (locale === 'bn' ? v.nameBn : v.nameEn);

  const request = async () => {
    if (!vet || !selectedPet) return;
    setNotice(null);
    const typedDay = toAsciiDigits(day.trim());
    const typedTime = toAsciiDigits(time.trim());
    // The typed time is Bangladesh time, whatever the phone is set to
    const at = new Date(`${typedDay}T${typedTime.padStart(5, '0')}:00+06:00`);
    const wrong = complaint.trim().length < 5 ? 'complaint' : !(at.getTime() > Date.now()) ? 'time' : null;
    setInvalid(wrong);
    if (wrong) return;
    setBusy(true);
    const { error } = await state.save(
      async (client) => {
        await createOnlineConsultation(client, {
          vetId: vet.vetId,
          petId: selectedPet.id,
          callMode: mode,
          chiefComplaint: complaint.trim(),
          scheduledAt: at.toISOString(),
          feeBdt: vet.feeBdt,
        });
      },
      () => t('common:load.actionFailed')
    );
    setBusy(false);
    setNotice(error ?? `${text('requested')} ${text('onWeb')}`);
    if (!error) setComplaint('');
  };

  const cancel = async (consult: OnlineConsultation) => {
    let refund = false;
    setBusy(true);
    const { error } = await state.save(
      async (client) => {
        refund = await cancelOnlineConsultation(client, consult.id);
      },
      () => text('cancelFailed')
    );
    setBusy(false);
    setCancelling(null);
    setNotice(error ?? text(refund ? 'refundAsked' : 'cancelled'));
  };

  if (state.status !== 'ready' || petsState.status !== 'ready') {
    return <LoadGate state={state.status === 'ready' ? petsState : state}>{null}</LoadGate>;
  }

  return (
    <Page title={text('callName')}>
      <Notice text={notice} />
      {pets.length === 0 ? (
        <Card>
          <Txt>{t('pets:needPet.message')}</Txt>
          <Btn label={t('pets:needPet.action')} onPress={() => router.navigate('/pets' as never)} />
        </Card>
      ) : !vet ? (
        <Card>
          <Txt>{text('noVets')}</Txt>
        </Card>
      ) : (
        <Card>
          <Choices
            value={vet.vetId}
            onChange={setVetId}
            options={vets.map((v) => ({
              id: v.vetId,
              label: `${vetName(v)} · ${formatCurrency(v.feeBdt, locale)}`,
            }))}
          />
          <PetPicker pets={pets} selectedPetId={selectedPet?.id ?? null} onSelectPet={setSelectedPet} />
          <Choices
            value={mode}
            onChange={setMode}
            options={[
              { id: 'video', label: t('calls:room.titleVideo') },
              { id: 'audio', label: t('calls:room.titleAudio') },
            ]}
          />
          <AuthField
            label={text('complaint')}
            autoCapitalize="sentences"
            multiline
            value={complaint}
            onChangeText={setComplaint}
            error={invalid === 'complaint' ? text('complaintShort') : undefined}
          />
          <AuthField label={text('day')} maxLength={10} value={day} onChangeText={setDay} />
          <AuthField
            label={text('time')}
            maxLength={5}
            value={time}
            onChangeText={setTime}
            error={invalid === 'time' ? text('badTime') : undefined}
          />
          <Btn label={text('request')} disabled={busy} onPress={() => void request()} />
        </Card>
      )}

      {consults.length === 0 && <Txt>{text('empty')}</Txt>}
      {consults.map((consult) => (
        <Card key={consult.id}>
          <Txt size={16} bold>
            {(locale === 'en' && consult.vetNameEn) || consult.vetName || text('callName')}
          </Txt>
          <StatusTag status={consult.status} label={t(`dash-work:doctor.consultStatus.${consult.status}`)} />
          <Txt>
            {[formatDateTime(consult.scheduledAt, locale), consult.petName, formatCurrency(consult.feeBdt, locale)]
              .filter(Boolean)
              .join(' · ')}
          </Txt>
          <Txt tone="textSecondary">{consult.chiefComplaint}</Txt>
          {canCancelConsult(consult, now) && (
            <>
              {new Date(consult.scheduledAt).getTime() > now && <Txt>{text('onWeb')}</Txt>}
              <Btn
                kind="secondary"
                label={text('cancel')}
                disabled={busy}
                onPress={() => setCancelling(consult)}
              />
            </>
          )}
        </Card>
      ))}

      {cancelling && (
        <Dialog title={text('cancelTitle')} onClose={() => setCancelling(null)}>
          <Txt>{text(cancelling.paymentStatus === 'paid' ? 'cancelPaid' : 'cancelText')}</Txt>
          <Btn kind="danger" label={text('cancel')} disabled={busy} onPress={() => void cancel(cancelling)} />
          <Btn kind="secondary" label={text('keep')} disabled={busy} onPress={() => setCancelling(null)} />
        </Dialog>
      )}
    </Page>
  );
}
