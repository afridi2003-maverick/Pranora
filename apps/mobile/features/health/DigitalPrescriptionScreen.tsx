import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { dhakaDay, formatDate, formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  createDigitalPrescription,
  getPrescribingContext,
  isEmptyMedicine,
  missingFromMedicine,
  type DigitalPrescriptionInput,
  type PrescribingVet,
  type PrescriptionItemInput,
  type PrescriptionVisit,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { SAMPLE_PRESCRIBING } from '../../lib/samples';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Choices, Notice, Page, Row, StatusTag, Txt } from '../payments/kit';

const EMPTY_MEDICINE: PrescriptionItemInput = {
  medicine: '',
  dosage: '',
  frequency: '',
  duration_days: null,
  instructions: '',
};

const decimal = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : null);

interface Prescribing {
  vet: PrescribingVet | null;
  visits: PrescriptionVisit[];
}

/** Lets a verified vet pick one of their visits, then write its prescription. */
export function DigitalPrescriptionScreen() {
  const { t } = useLocale();
  const { user } = useSession();
  const { booking } = useLocalSearchParams<{ booking?: string }>();
  const [chosen, setChosen] = useState<PrescriptionVisit | null>(null);
  const [{ vet, visits }, state] = useLiveData<Prescribing>(
    (client) => getPrescribingContext(client, user!.id),
    { empty: { vet: null, visits: [] }, sample: SAMPLE_PRESCRIBING }
  );
  // Kept as an object: the visit must not disappear from the screen when the list loads again
  const visit = chosen ?? visits.find((v) => v.bookingId === booking) ?? null;

  if (state.status !== 'ready' || !vet || visits.length === 0) {
    return (
      <LoadGate state={state}>
        <AppStateView title={t(vet ? 'health:prescription.noVisits' : 'health:prescription.vetOnlyNotice')} />
      </LoadGate>
    );
  }
  if (visit) {
    return (
      <PrescriptionEditor
        key={visit.bookingId}
        patient={visit}
        vet={vet}
        save={state.save}
        onBack={() => setChosen(null)}
        canGoBack={chosen !== null}
      />
    );
  }
  return (
    <Page title={t('dash-work:doctor.prescription.title')} subtitle={t('dash-work:doctor.prescription.text')}>
      {visits.map((v) => (
        <Card key={v.bookingId}>
          <Txt bold>{v.petName}</Txt>
          <Txt size={13} tone="textSecondary">
            {[t(`pets:species.${v.species}`), v.ownerName, v.bookingCode].filter(Boolean).join(' • ')}
          </Txt>
          <Btn kind="secondary" label={t('health:prescription.write')} onPress={() => setChosen(v)} />
        </Card>
      ))}
    </Page>
  );
}

interface PrescriptionEditorProps {
  patient: PrescriptionVisit;
  vet: PrescribingVet;
  save: LiveState['save'];
  onBack: () => void;
  canGoBack: boolean;
}

function PrescriptionEditor({ patient, vet, save, onBack, canGoBack }: PrescriptionEditorProps) {
  const { t, isBangla, locale } = useLocale();
  const text = (key: string) => t(`health:prescription.${key}`);

  // Every clinical field starts empty: a pre-filled diagnosis or medicine could be issued by mistake.
  const [visitDate, setVisitDate] = useState(() => dhakaDay());
  const [diagnosis, setDiagnosis] = useState('');
  const [findings, setFindings] = useState('');
  const [weight, setWeight] = useState('');
  const [temperature, setTemperature] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionItemInput[]>([{ ...EMPTY_MEDICINE }]);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [showMissing, setShowMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The saved prescription. Once it is set, only this is shown. */
  const [issued, setIssued] = useState<DigitalPrescriptionInput | null>(null);

  const draft: DigitalPrescriptionInput = {
    petId: patient.petId,
    bookingId: patient.isConsult ? undefined : patient.bookingId,
    consultationId: patient.isConsult ? patient.bookingId : undefined,
    vetId: vet.vetId,
    visitDate: toAsciiDigits(visitDate.trim()),
    diagnosis: diagnosis.trim(),
    findings: findings.trim(),
    weightKg: decimal(weight),
    temperatureC: decimal(temperature),
    medicines: medicines
      .filter((m) => !isEmptyMedicine(m))
      .map((m) => ({
        ...m,
        medicine: m.medicine.trim(),
        dosage: m.dosage?.trim(),
        frequency: m.frequency?.trim(),
        instructions: m.instructions?.trim(),
      })),
    advice: advice.trim(),
    followUpDate: toAsciiDigits(followUpDate.trim()) || null,
  };

  const editMedicine = (index: number, change: Partial<PrescriptionItemInput>) =>
    setMedicines((prev) => prev.map((m, i) => (i === index ? { ...m, ...change } : m)));

  const inRange = (value: number | null | undefined, min: number, max: number) =>
    value == null || (value >= min && value <= max);

  const problem = (): string | null => {
    if (!draft.diagnosis) return t('health:validation.diagnosis_required');
    if (!inRange(draft.weightKg, 0.01, 200))
      return isBangla ? 'ওজন ০ থেকে ২০০ কেজির মধ্যে লিখুন।' : 'Enter a weight between 0 and 200 kg.';
    if (!inRange(draft.temperatureC, 30, 45))
      return isBangla ? 'তাপমাত্রা ৩০ থেকে ৪৫ ডিগ্রির মধ্যে লিখুন।' : 'Enter a temperature between 30 and 45 °C.';
    if (draft.medicines.some((m) => missingFromMedicine(m).medicine || missingFromMedicine(m).dosage)) {
      setShowMissing(true);
      return text('fixRows');
    }
    if (draft.medicines.length === 0) return t('health:validation.medicine_required');
    return null;
  };

  const issue = async () => {
    const found = problem();
    setError(found);
    if (found) return;
    setBusy(true);
    const result = await save(
      async (client) => {
        const saved = await createDigitalPrescription(client, draft);
        if (saved.error) throw new Error(saved.error);
      },
      (cause) => {
        const message = cause instanceof Error ? cause.message : '';
        return t(message.startsWith('health:') ? message : 'common:load.actionFailed');
      }
    );
    setBusy(false);
    if (result.error) setError(result.error);
    else setIssued(draft);
  };

  const vetName = (isBangla ? vet.nameBn : vet.nameEn) || vet.nameEn;
  const patientLine = [t(`pets:species.${patient.species}`), patient.ownerName, patient.bookingCode]
    .filter(Boolean)
    .join(' • ');
  const shown = issued ?? draft;
  const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value, locale) : value);

  return (
    <Page title={patient.petName} subtitle={patientLine}>
      {canGoBack && (
        <Btn
          kind="secondary"
          label={isBangla ? 'অন্য ভিজিট বেছে নিন' : 'Choose another visit'}
          onPress={onBack}
          disabled={busy}
        />
      )}
      <Notice text={issued ? text('locked') : error} />
      {!issued && (
        <Choices<'edit' | 'preview'>
          value={view}
          onChange={setView}
          options={[
            { id: 'edit', label: t('dash-work:doctor.prescription.edit') },
            { id: 'preview', label: isBangla ? 'প্রিভিউ' : 'Preview' },
          ]}
        />
      )}

      {!issued && view === 'edit' ? (
        <>
          <Card>
            <AuthField
              label={isBangla ? 'ভিজিটের তারিখ' : 'Visit date'}
              placeholder="YYYY-MM-DD"
              maxLength={10}
              value={visitDate}
              onChangeText={setVisitDate}
            />
            <AuthField
              label={text('diagnosis')}
              placeholder={text('diagnosisPlaceholder')}
              maxLength={500}
              value={diagnosis}
              onChangeText={setDiagnosis}
            />
            <AuthField
              label={text('findings')}
              placeholder={text('findingsPlaceholder')}
              maxLength={2000}
              multiline
              value={findings}
              onChangeText={setFindings}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AuthField label={text('weight')} keyboardType="decimal-pad" value={weight} onChangeText={setWeight} />
              </View>
              <View style={{ flex: 1 }}>
                <AuthField
                  label={text('temp')}
                  keyboardType="decimal-pad"
                  value={temperature}
                  onChangeText={setTemperature}
                />
              </View>
            </View>
          </Card>

          <Txt size={16} bold>{text('medicines')}</Txt>
          {medicines.map((medicine, index) => {
            const missing = missingFromMedicine(medicine);
            return (
              <Card key={index}>
                <AuthField
                  label={`${formatNumber(index + 1, locale)}. ${text('medicineName')}`}
                  placeholder={text('medicinePlaceholder')}
                  error={showMissing && missing.medicine ? text('medicineMissing') : undefined}
                  value={medicine.medicine}
                  onChangeText={(value) => editMedicine(index, { medicine: value })}
                />
                <AuthField
                  label={text('dosage')}
                  placeholder={text('dosagePlaceholder')}
                  error={showMissing && missing.dosage ? text('dosageMissing') : undefined}
                  value={medicine.dosage ?? ''}
                  onChangeText={(value) => editMedicine(index, { dosage: value })}
                />
                <AuthField
                  label={text('frequency')}
                  placeholder={text('frequencyPlaceholder')}
                  value={medicine.frequency ?? ''}
                  onChangeText={(value) => editMedicine(index, { frequency: value })}
                />
                <AuthField
                  label={text('duration')}
                  keyboardType="number-pad"
                  maxLength={3}
                  value={medicine.duration_days ? formatNumber(medicine.duration_days, locale) : ''}
                  onChangeText={(value) =>
                    editMedicine(index, { duration_days: parseInt(toAsciiDigits(value), 10) || null })
                  }
                />
                <AuthField
                  label={text('instructions')}
                  placeholder={text('instructionsPlaceholder')}
                  value={medicine.instructions ?? ''}
                  onChangeText={(value) => editMedicine(index, { instructions: value })}
                />
                {medicines.length > 1 && (
                  <Btn
                    kind="secondary"
                    label={isBangla ? 'মুছুন' : 'Remove'}
                    onPress={() => setMedicines((prev) => prev.filter((_, i) => i !== index))}
                  />
                )}
              </Card>
            );
          })}
          <Btn
            kind="secondary"
            label={text('addMedicine')}
            onPress={() => setMedicines((prev) => [...prev, { ...EMPTY_MEDICINE }])}
          />

          <Card>
            <AuthField
              label={text('advice')}
              placeholder={text('advicePlaceholder')}
              maxLength={2000}
              multiline
              value={advice}
              onChangeText={setAdvice}
            />
            <AuthField
              label={text('followUp')}
              placeholder="YYYY-MM-DD"
              maxLength={10}
              value={followUpDate}
              onChangeText={setFollowUpDate}
            />
          </Card>
          <Notice text={error} />
          <Btn disabled={busy} label={text(busy ? 'saving' : 'saveAndIssue')} onPress={() => void issue()} />
        </>
      ) : (
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <StatusTag status={issued ? 'completed' : 'pending'} label={text(issued ? 'issued' : 'draft')} />
          </View>
          <Txt size={17} bold>{vetName}</Txt>
          {vet.degrees && <Txt size={13} tone="textSecondary">{vet.degrees}</Txt>}
          {vet.bvcRegNo && (
            <Txt size={13} tone="textSecondary">
              {`${isBangla ? 'বিভিসি রেজিঃ নং' : 'BVC Reg. No'}: ${vet.bvcRegNo}`}
            </Txt>
          )}
          <Txt size={13}>{[patient.clinicName, patient.clinicPhone].filter(Boolean).join(' • ')}</Txt>
          <Row label={text('patientInfo')} value={patient.petName} />
          <Row label={isBangla ? 'ভিজিটের তারিখ' : 'Visit date'} value={day(shown.visitDate)} />
          {shown.weightKg ? <Row label={text('weight')} value={formatNumber(shown.weightKg, locale)} /> : null}
          {shown.temperatureC ? <Row label={text('temp')} value={formatNumber(shown.temperatureC, locale)} /> : null}
          <Row label={text('diagnosis')} value={shown.diagnosis || '—'} />
          {shown.findings ? <Txt size={13} tone="textSecondary">{shown.findings}</Txt> : null}
          <Txt size={16} bold>{text('medicines')}</Txt>
          {shown.medicines.map((m, index) => (
            <View key={index}>
              <Txt bold>{`${formatNumber(index + 1, locale)}. ${m.medicine}`}</Txt>
              <Txt size={13} tone="textSecondary">
                {[
                  m.dosage,
                  m.frequency,
                  m.duration_days && `${formatNumber(m.duration_days, locale)} ${isBangla ? 'দিন' : 'days'}`,
                  m.instructions,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </Txt>
            </View>
          ))}
          {shown.advice ? <Txt size={13}>{`${text('advice')}: ${shown.advice}`}</Txt> : null}
          {shown.followUpDate ? <Row label={text('followUp')} value={day(shown.followUpDate)} /> : null}
        </Card>
      )}
    </Page>
  );
}
