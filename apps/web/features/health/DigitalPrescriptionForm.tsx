'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input } from '@pranora/ui';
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
import { useSession } from '../../hooks/useSession';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { toDhakaDate } from '../../lib/booking';
import { addDemoPrescription, demoPrescribing } from '../../lib/demoWork';

const EMPTY_MEDICINE: PrescriptionItemInput = {
  medicine: '',
  dosage: '',
  frequency: '',
  duration_days: null,
  instructions: '',
};

/** Lets a verified vet pick one of their visits, then write its prescription. */
export function DigitalPrescriptionForm() {
  const { t, isBangla } = useLocale();
  const { user } = useSession();
  const requested = useSearchParams();
  const [chosenId, setChosenId] = useState(
    requested?.get('booking') ?? requested?.get('consult') ?? ''
  );
  const [{ vet, visits }, , loadState] = useLiveData<{
    vet: PrescribingVet | null;
    visits: PrescriptionVisit[];
  }>((client) => getPrescribingContext(client, user!.id), {
    empty: { vet: null, visits: [] },
    sample: demoPrescribing,
  });
  const visit = visits.find((v) => v.bookingId === chosenId);

  return (
    <>
    <div className="print:hidden">
      <PageHeading
        title={t('dash-work:doctor.prescription.title')}
        text={t('dash-work:doctor.prescription.text')}
      />
    </div>
    <LoadGate state={loadState}>
      {!vet || visits.length === 0 ? (
        <EmptyState
          title={t(vet ? 'health:prescription.noVisits' : 'health:prescription.vetOnlyNotice')}
        />
      ) : (
        <>
          <label className="block text-sm font-semibold text-content-primary print:hidden">
            {t('health:prescription.chooseVisit')}
            <select
              value={visit ? chosenId : ''}
              onChange={(e) => setChosenId(e.target.value)}
              className="mt-1 block w-full min-h-[48px] rounded-xl border border-stroke-subtle bg-app-card px-3 text-base font-normal"
            >
              <option value="">{t('health:prescription.chooseVisitHint')}</option>
              {visits.map((v) => (
                <option key={v.bookingId} value={v.bookingId}>
                  {[v.petName, v.ownerName, v.bookingCode].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </label>
          {visit && (
            <PrescriptionEditor key={visit.bookingId} patient={visit} vet={vet} isBangla={isBangla} />
          )}
        </>
      )}
    </LoadGate>
    </>
  );
}

interface PrescriptionEditorProps {
  patient: PrescriptionVisit;
  vet: PrescribingVet;
  isBangla: boolean;
  /** Written beside a running call, where the page is not meant for printing. */
  inCall?: boolean;
  onIssued?: () => void;
}

export function PrescriptionEditor({
  patient,
  vet,
  isBangla,
  inCall = false,
  onIssued,
}: PrescriptionEditorProps) {
  const { t: translate } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const vetName = (isBangla ? vet.nameBn : vet.nameEn) || vet.nameEn;

  // Every clinical field starts empty: a pre-filled diagnosis or medicine could be issued by mistake.
  const [visitDate, setVisitDate] = useState(() => toDhakaDate(new Date()));
  const [diagnosis, setDiagnosis] = useState('');
  const [findings, setFindings] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [temperatureC, setTemperatureC] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionItemInput[]>([{ ...EMPTY_MEDICINE }]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  /** The saved prescription. Once it is set, only this is shown and printed. */
  const [issued, setIssued] = useState<DigitalPrescriptionInput | null>(null);
  /** Goes up on every try with an unfinished medicine row; 0 marks no rows yet. */
  const [showMissing, setShowMissing] = useState(0);
  const formRef = useFocusFirstError<HTMLDivElement>(showMissing);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

  const t = {
    clinicalSection: isBangla ? 'ক্লিনিক্যাল ডায়াগনোসিস ও লক্ষণ' : 'Clinical Diagnosis & Vitals',
    rxSection: isBangla ? 'নির্ধারিত ওষুধসমূহ' : 'Prescribed Medicines (Rx)',
    adviceSection: isBangla ? 'পরামর্শ ও পরবর্তী ভিজিট' : 'Advice & Follow-up',
    diagnosis: isBangla ? 'রোগ নির্ণয় / ডায়াগনোসিস' : 'Diagnosis',
    findings: isBangla ? 'শারীরিক লক্ষণ ও পরীক্ষা' : 'Clinical Findings',
    weight: isBangla ? 'ওজন (কেজি)' : 'Weight (kg)',
    temp: isBangla ? 'তাপমাত্রা (°সে)' : 'Temp (°C)',
    date: isBangla ? 'তারিখ' : 'Date',
    addMedicine: isBangla ? '+ ওষুধ যোগ করুন' : '+ Add Medicine',
    medicine: isBangla ? 'ওষুধের নাম' : 'Medicine Name',
    dosage: isBangla ? 'ডোজ' : 'Dosage',
    frequency: isBangla ? 'নিয়ম' : 'Frequency',
    duration: isBangla ? 'দিন' : 'Days',
    instructions: isBangla ? 'নির্দেশনা' : 'Instructions',
    advice: isBangla ? 'খাদ্য ও সাধারণ পরামর্শ' : 'Dietary & General Advice',
    followUp: isBangla ? 'পরবর্তী ফলো-আপ তারিখ' : 'Follow-up Date',
    saveAndIssue: isBangla ? 'প্রেসক্রিপশন প্রদান করুন' : 'Issue Prescription',
    saving: isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...',
    saveSuccess: isBangla ? 'প্রেসক্রিপশন সফলভাবে ইস্যু করা হয়েছে!' : 'Prescription successfully issued & linked to pet health records!',
    print: isBangla ? 'প্রিন্ট করুন' : 'Print Rx',
    remove: isBangla ? 'মুছুন' : 'Remove',
    regNo: isBangla ? 'বিভিসি রেজিঃ নং' : 'BVC Reg. No',
  };

  function handleAddMedicine() {
    setMedicines((prev) => [
      ...prev,
      { ...EMPTY_MEDICINE },
    ]);
  }

  function handleRemoveMedicine(idx: number) {
    setMedicines((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleUpdateMedicine(idx: number, updates: Partial<PrescriptionItemInput>) {
    setMedicines((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, ...updates } : m))
    );
  }

  const draft: DigitalPrescriptionInput = {
    petId: patient.petId,
    bookingId: patient.isConsult ? undefined : patient.bookingId,
    consultationId: patient.isConsult ? patient.bookingId : undefined,
    vetId: vet.vetId,
    visitDate,
    diagnosis: diagnosis.trim(),
    findings: findings.trim(),
    weightKg: weightKg ? parseFloat(weightKg) : null,
    temperatureC: temperatureC ? parseFloat(temperatureC) : null,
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
    followUpDate: followUpDate || null,
  };
  const shown = issued ?? draft;

  async function handleSavePrescription() {
    setErrorMsg(null);

    if (!diagnosis.trim()) {
      setErrorMsg(
        isBangla ? 'অনুগ্রহ করে রোগ নির্ণয় লিখুন।' : 'Please enter a clinical diagnosis.'
      );
      return;
    }

    const payload = draft;
    if (
      payload.medicines.some((m) => {
        const missing = missingFromMedicine(m);
        return missing.medicine || missing.dosage;
      })
    ) {
      setShowMissing((n) => n + 1);
      setErrorMsg(translate('health:prescription.fixRows'));
      return;
    }
    if (payload.medicines.length === 0) {
      setErrorMsg(
        isBangla
          ? 'অন্তত একটি ওষুধ ও ডোজ যোগ করুন।'
          : 'Please include at least one medicine with a dosage.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      if (isLive) {
        const { error } = await createDigitalPrescription(supabase, payload);
        if (error) {
          setErrorMsg(
            translate((error.startsWith('health:') ? error : 'common:load.actionFailed') as 'common:load.actionFailed')
          );
          return;
        }
      } else {
        addDemoPrescription(payload);
      }
      setIssued(payload);
      onIssued?.();
      showToast({ type: 'success', message: t.saveSuccess });
    } catch {
      setErrorMsg(translate('common:load.actionFailed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div ref={formRef} className="space-y-6">
      <div className="print:hidden">
        {issued ? (
          <p role="status" className="p-4 rounded-xl bg-app-tinted text-base text-content-primary">
            {translate('health:prescription.locked')}
            {inCall && ` ${translate('dash-work:doctor.callPrescription.saved')}`}
          </p>
        ) : (
          <FilterTabs
            label={translate('dash-work:doctor.prescription.view')}
            value={viewMode}
            onChange={setViewMode}
            options={(['edit', 'preview'] as const).map((value) => ({
              value,
              label: translate(`dash-work:doctor.prescription.${value}`),
            }))}
          />
        )}
      </div>

      {/* ── MODE 1: EDIT FORM ── */}
      {!issued && viewMode === 'edit' && (
        <div className="space-y-6">
          {/* Patient Card Banner */}
          <Card className="p-4 bg-app-elevated border border-stroke-medium">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-content-secondary block">{isBangla ? 'পোষা প্রাণী' : 'Pet'}:</span>
                <span className="font-bold text-content-primary text-sm">{patient.petName}</span>
                <span className="text-content-secondary block">{translate(`pets:species.${patient.species}`)}</span>
              </div>
              <div>
                <span className="text-content-secondary block">{isBangla ? 'মালিক' : 'Owner'}:</span>
                <span className="font-semibold text-content-primary text-sm">{patient.ownerName}</span>
              </div>
              <div>
                <span className="text-content-secondary block">{isBangla ? 'বুকিং কোড' : 'Booking Code'}:</span>
                <span className="font-mono font-semibold text-content-primary">{patient.bookingCode}</span>
              </div>
              <div>
                <span className="text-content-secondary block">{t.date}:</span>
                <input aria-label={isBangla ? 'ভিজিটের তারিখ' : 'Visit date'}
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="font-mono min-h-[48px] w-full text-base border border-stroke-subtle rounded-md px-2 bg-app-card"
                />
              </div>
            </div>
          </Card>

          {/* Clinical Findings & Vitals */}
          <Card className="p-5 space-y-4">
            <h2 className="text-lg font-bold text-content-primary">
              {t.clinicalSection}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label={t.diagnosis}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g. Acute Bacterial Gastritis"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t.weight}
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="4.2"
                />
                <Input
                  label={t.temp}
                  type="number"
                  step="0.1"
                  value={temperatureC}
                  onChange={(e) => setTemperatureC(e.target.value)}
                  placeholder="39.2"
                />
              </div>
            </div>

            <div>
              <label htmlFor="digital-prescription-form-1" className="text-sm font-medium text-content-primary block mb-1">{t.findings}</label>
              <textarea id="digital-prescription-form-1"
                rows={2}
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                className="w-full text-base border border-stroke-subtle bg-app-card text-content-primary rounded-md p-3 focus:ring-2 focus:ring-stroke-focus outline-none"
              />
            </div>
          </Card>

          {/* Medicines (Rx) */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl font-serif font-black text-content-primary">℞</span>
                <h2 className="text-lg font-bold text-content-primary">
                  {t.rxSection}
                </h2>
              </div>
              <Button variant="secondary" onClick={handleAddMedicine}>
                {t.addMedicine}
              </Button>
            </div>

            <div className="space-y-3">
              {medicines.map((m, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-app-elevated rounded-xl border border-stroke-subtle space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-content-primary font-mono">#{formatNumber(idx + 1, isBangla ? 'bn' : 'en')}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMedicine(idx)}
                      className="min-h-[48px] px-3 text-base text-danger font-semibold"
                    >
                      {t.remove}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <Input
                        label={t.medicine}
                        value={m.medicine}
                        onChange={(e) => handleUpdateMedicine(idx, { medicine: e.target.value })}
                        placeholder="e.g. Cefpet 50mg"
                        required
                        error={
                          showMissing > 0 && missingFromMedicine(m).medicine
                            ? translate('health:prescription.medicineMissing')
                            : undefined
                        }
                      />
                    </div>
                    <div>
                      <Input
                        label={t.dosage}
                        value={m.dosage ?? ''}
                        onChange={(e) => handleUpdateMedicine(idx, { dosage: e.target.value })}
                        placeholder="e.g. 1 tab / 2.5ml"
                        required
                        error={
                          showMissing > 0 && missingFromMedicine(m).dosage
                            ? translate('health:prescription.dosageMissing')
                            : undefined
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <Input
                        label={t.frequency}
                        value={m.frequency ?? ''}
                        onChange={(e) => handleUpdateMedicine(idx, { frequency: e.target.value })}
                        placeholder="e.g. 1-0-1"
                      />
                    </div>
                    <div>
                      <Input
                        label={t.duration}
                        type="number"
                        value={m.duration_days ? String(m.duration_days) : ''}
                        onChange={(e) =>
                          handleUpdateMedicine(idx, { duration_days: parseInt(e.target.value, 10) || null })
                        }
                        placeholder="7"
                      />
                    </div>
                    <div>
                      <Input
                        label={t.instructions}
                        value={m.instructions ?? ''}
                        onChange={(e) => handleUpdateMedicine(idx, { instructions: e.target.value })}
                        placeholder="e.g. After meals"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Advice & Follow-up */}
          <Card className="p-5 space-y-4">
            <h2 className="text-lg font-bold text-content-primary">
              {t.adviceSection}
            </h2>

            <div>
              <label htmlFor="digital-prescription-form-2" className="text-sm font-medium text-content-primary block mb-1">{t.advice}</label>
              <textarea id="digital-prescription-form-2"
                rows={3}
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                className="w-full text-base border border-stroke-subtle bg-app-card text-content-primary rounded-md p-3 focus:ring-2 focus:ring-stroke-focus outline-none"
              />
            </div>

            <div className="w-full sm:w-64">
              <Input
                label={t.followUp}
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </Card>

          {/* Beside the button: on a long form a message at the top goes unseen */}
          {errorMsg && (
            <div role="alert" className="p-4 bg-danger-soft border border-danger-line rounded-xl text-danger text-base font-medium">
              {errorMsg}
            </div>
          )}
          {/* Save Action */}
          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              onClick={handleSavePrescription}
              isLoading={isSubmitting}
            >
              {isSubmitting ? t.saving : t.saveAndIssue}
            </Button>
          </div>
        </div>
      )}

      {/* ── MODE 2: OFFICIAL RX PREVIEW & PRINT PAD ── */}
      {(issued || viewMode === 'preview') && (
        <Card className="p-4 sm:p-8 border-2 border-stroke-medium bg-app-card text-content-primary space-y-6 shadow-md print:shadow-none print:border-none">
          {/* Letterhead Header */}
          <div className="border-b-2 border-stroke-active pb-4 flex flex-col sm:flex-row justify-between items-start gap-4">
            <div>
              <h2 className="text-xl font-bold text-content-primary">{vetName}</h2>
              <p className="text-sm text-content-secondary">{vet.degrees}</p>
              <div className="mt-1 flex items-center gap-2">
                <Chip
                  variant="status"
                  label={`${t.regNo}: ${vet.bvcRegNo ?? '—'}`}
                  statusType="confirmed"
                />
              </div>
            </div>
            <div className="sm:text-right">
              <div className="font-bold text-sm text-content-primary">{patient.clinicName}</div>
              <div className="text-sm text-content-secondary">{patient.clinicPhone}</div>
              <div className="text-sm text-content-secondary font-mono mt-1">Rx #{patient.bookingCode}</div>
            </div>
          </div>

          {/* Patient Details Bar */}
          <div className="bg-app-elevated p-4 rounded-xl border border-stroke-subtle grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-content-secondary block">{isBangla ? 'রোগী' : 'Patient'}:</span>
              <span className="font-bold text-content-primary text-sm">{patient.petName}</span>
              <span className="text-content-secondary block">{translate(`pets:species.${patient.species}`)}</span>
            </div>
            <div>
              <span className="text-content-secondary block">{isBangla ? 'মালিক' : 'Owner'}:</span>
              <span className="font-semibold text-content-primary">{patient.ownerName}</span>
            </div>
            <div>
              <span className="text-content-secondary block">{isBangla ? 'ওজন / তাপমাত্রা' : 'Weight / Temp'}:</span>
              <span className="font-semibold text-content-primary">{shown.weightKg ? `${shown.weightKg} kg` : '—'} · {shown.temperatureC ? `${shown.temperatureC}°C` : '—'}</span>
            </div>
            <div>
              <span className="text-content-secondary block">{t.date}:</span>
              <span className="font-semibold text-content-primary">{formatDate(shown.visitDate, isBangla ? 'bn' : 'en')}</span>
            </div>
          </div>

          {/* Diagnosis & Findings */}
          <div className="border-b border-stroke-subtle pb-3 space-y-1 text-sm">
            <span className="font-bold text-content-primary uppercase tracking-wide">{t.diagnosis}:</span>{' '}
            <span className="font-semibold text-content-primary">{shown.diagnosis}</span>
            {shown.findings && (
              <p className="text-content-secondary mt-1 italic">{shown.findings}</p>
            )}
          </div>

          {/* ℞ Symbol and Medicines Table */}
          <div className="space-y-4">
            <div className="text-4xl font-serif font-black text-content-primary select-none">
              ℞
            </div>

            <div className="divide-y divide-stroke-subtle border rounded-xl overflow-hidden">
              <div className="bg-app-elevated text-content-primary text-sm font-bold px-4 py-2 grid grid-cols-12 gap-2">
                <div className="col-span-1">#</div>
                <div className="col-span-5">{t.medicine}</div>
                <div className="col-span-2">{t.dosage}</div>
                <div className="col-span-2">{t.frequency}</div>
                <div className="col-span-2 text-right">{t.duration}</div>
              </div>

              {shown.medicines.map((m, i) => (
                <div key={i} className="px-4 py-3 text-sm grid grid-cols-12 gap-2 items-center hover:bg-app-elevated">
                  <div className="col-span-1 font-bold text-content-secondary">{formatNumber(i + 1, isBangla ? 'bn' : 'en')}</div>
                  <div className="col-span-5">
                    <span className="font-bold text-content-primary text-sm block">{m.medicine}</span>
                    {m.instructions && (
                      <span className="text-content-secondary italic text-sm block mt-0.5">
                        ↳ {m.instructions}
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 font-medium text-content-primary">{m.dosage || '—'}</div>
                  <div className="col-span-2 font-mono text-content-primary">{m.frequency || '—'}</div>
                  <div className="col-span-2 text-right font-medium text-content-primary">
                    {m.duration_days
                      ? isBangla
                        ? `${formatNumber(m.duration_days, 'bn')} দিন`
                        : `${m.duration_days} days`
                      : '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Advice */}
          {shown.advice && (
            <div className="bg-app-elevated border border-stroke-medium rounded-xl p-4 text-sm space-y-1">
              <span className="font-bold text-content-primary uppercase tracking-wide">{t.advice}:</span>
              <p className="text-content-primary leading-relaxed">{shown.advice}</p>
            </div>
          )}

          {/* Footer: Follow up & Signature */}
          <div className="pt-8 border-t border-stroke-subtle flex flex-col sm:flex-row justify-between items-end gap-6 text-sm">
            <div>
              {shown.followUpDate && (
                <div className="p-2.5 bg-warning-soft border border-warning-line rounded-lg text-warning">
                  <span className="font-bold">{t.followUp}:</span>{' '}
                  {formatDate(shown.followUpDate, isBangla ? 'bn' : 'en')}
                </div>
              )}
            </div>

            <div className="text-center sm:text-right">
              <div className="w-48 border-b border-stroke-medium mb-1" />
              <div className="font-bold text-content-primary">{vetName}</div>
              <div className="text-content-secondary font-mono text-sm">{vet.bvcRegNo}</div>
              <div className={`text-sm font-bold mt-1 ${issued ? 'text-accent' : 'text-danger'}`}>
                {translate(issued ? 'health:prescription.issued' : 'health:prescription.draft')}
              </div>
            </div>
          </div>

          {/* Print button (hidden during print) */}
          {!inCall && (
            <div className="flex justify-end pt-4 print:hidden">
              <Button variant="primary" size="md" onClick={() => window.print()}>
                {t.print}
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
