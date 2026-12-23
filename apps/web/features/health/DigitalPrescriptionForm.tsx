'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input } from '@pranora/ui';
import {
  createDigitalPrescription,
  getPrescribingContext,
  type DigitalPrescriptionInput,
  type PrescribingVet,
  type PrescriptionItemInput,
  type PrescriptionVisit,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { LoadGate } from '../../components/LoadGate';

const SAMPLE_VISIT: PrescriptionVisit = {
  petId: 'pet-001',
  petName: 'মতি (Moti)',
  species: 'cat',
  ownerName: 'রাহেলা খানম (Rahela Khanam)',
  bookingId: 'book-001',
  bookingCode: 'PB-20260320-001',
  clinicName: 'PranoraCare Veterinary Clinic, Dhanmondi',
  clinicPhone: '+8801711000111',
};

const SAMPLE_VET: PrescribingVet = {
  vetId: 'vet-001',
  nameBn: 'ডাঃ আমিনা বেগম',
  nameEn: 'Dr. Amina Begum',
  degrees: 'DVM (BAU), MS in Small Animal Surgery',
  bvcRegNo: 'BVC-VET-4821',
};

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
  const requested = useSearchParams()?.get('booking') ?? '';
  const [chosenId, setChosenId] = useState(requested);
  const [{ vet, visits }, , loadState] = useLiveData<{
    vet: PrescribingVet | null;
    visits: PrescriptionVisit[];
  }>((client) => getPrescribingContext(client, user!.id), {
    empty: { vet: null, visits: [] },
    sample: { vet: SAMPLE_VET, visits: [SAMPLE_VISIT] },
  });
  const visit = visits.find((v) => v.bookingId === chosenId);

  return (
    <LoadGate state={loadState}>
      {!vet || visits.length === 0 ? (
        <Card className="p-8 text-center text-foreground">
          {t(vet ? 'health:prescription.noVisits' : 'health:prescription.vetOnlyNotice')}
        </Card>
      ) : (
        <>
          <label className="block max-w-4xl mx-auto px-4 pt-6 text-sm font-semibold text-foreground print:hidden">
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
  );
}

interface PrescriptionEditorProps {
  patient: PrescriptionVisit;
  vet: PrescribingVet;
  isBangla: boolean;
}

function PrescriptionEditor({ patient, vet, isBangla }: PrescriptionEditorProps) {
  const { t: translate } = useLocale();
  const { supabase, isLive } = useSession();
  const vetName = (isBangla ? vet.nameBn : vet.nameEn) || vet.nameEn;

  // Every clinical field starts empty: a pre-filled diagnosis or medicine could be issued by mistake.
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [diagnosis, setDiagnosis] = useState('');
  const [findings, setFindings] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [temperatureC, setTemperatureC] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionItemInput[]>([{ ...EMPTY_MEDICINE }]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');

  const t = {
    title: isBangla ? 'ডিজিটাল প্রেসক্রিপশন' : 'Digital Prescription',
    subtitle: isBangla ? 'পশুচিকিৎসকের অফিসিয়াল প্রেসক্রিপশন প্যাড' : 'Official Veterinary Prescription Pad',
    vetOnly: isBangla ? 'শুধুমাত্র নিবন্ধিত পশুচিকিৎসক (Vet) প্রেসক্রিপশন তৈরি করতে পারেন' : 'Prescription authoring is restricted to licensed veterinarians',
    editMode: isBangla ? 'সম্পাদনা মোড' : 'Edit Mode',
    previewMode: isBangla ? 'প্রেসক্রিপশন প্রিভিউ / প্রিন্ট' : 'Rx Preview / Print',
    patientSection: isBangla ? 'রোগী ও অ্যাপয়েন্টমেন্ট বিবরণ' : 'Patient & Appointment Details',
    clinicalSection: isBangla ? 'ক্লিনিক্যাল ডায়াগনোসিস ও লক্ষণ' : 'Clinical Diagnosis & Vitals',
    rxSection: isBangla ? 'নির্ধারিত ওষুধসমূহ (Rx)' : 'Prescribed Medicines (Rx)',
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

  async function handleSavePrescription() {
    setErrorMsg(null);
    setIsSuccess(false);

    if (!diagnosis.trim()) {
      setErrorMsg(
        isBangla ? 'অনুগ্রহ করে রোগ নির্ণয় (Diagnosis) লিখুন।' : 'Please enter a clinical diagnosis.'
      );
      return;
    }

    const validMedicines = medicines.filter((m) => m.medicine.trim() && (m.dosage?.trim() ?? ''));
    if (validMedicines.length === 0) {
      setErrorMsg(
        isBangla
          ? 'অন্তত একটি ওষুধ ও ডোজ যোগ করুন।'
          : 'Please include at least one medicine with a dosage.'
      );
      return;
    }

    setIsSubmitting(true);

    const payload: DigitalPrescriptionInput = {
      petId: patient.petId,
      bookingId: patient.bookingId,
      vetId: vet.vetId,
      visitDate,
      diagnosis: diagnosis.trim(),
      findings: findings.trim(),
      weightKg: weightKg ? parseFloat(weightKg) : null,
      temperatureC: temperatureC ? parseFloat(temperatureC) : null,
      medicines: validMedicines,
      advice: advice.trim(),
      followUpDate: followUpDate || null,
    };

    try {
      if (isLive) {
        const { error } = await createDigitalPrescription(supabase, payload);
        if (error) {
          setErrorMsg(
            translate((error.startsWith('health:') ? error : 'common:load.actionFailed') as 'common:load.actionFailed')
          );
          return;
        }
      }
      setIsSuccess(true);
      setViewMode('preview');
    } catch {
      setErrorMsg(translate('common:load.actionFailed'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900">{t.title}</h1>
          <p className="text-sm text-gray-500">{t.subtitle}</p>
        </div>

        {/* View mode toggle */}
        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === 'edit' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('edit')}
          >
            ✏️ {t.editMode}
          </Button>
          <Button
            variant={viewMode === 'preview' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('preview')}
          >
            📄 {t.previewMode}
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {isSuccess && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-green-800 text-sm font-medium flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span>✓</span>
            <span>{t.saveSuccess}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => window.print()}>
            🖨️ {t.print}
          </Button>
        </div>
      )}

      {/* ── MODE 1: EDIT FORM ── */}
      {viewMode === 'edit' && (
        <div className="space-y-6">
          {/* Patient Card Banner */}
          <Card className="p-4 bg-blue-50/50 border border-blue-100">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-gray-400 block">{isBangla ? 'পোষা প্রাণী' : 'Pet'}:</span>
                <span className="font-bold text-gray-900 text-sm">{patient.petName}</span>
                <span className="text-gray-500 block capitalize">{patient.species}</span>
              </div>
              <div>
                <span className="text-gray-400 block">{isBangla ? 'মালিক' : 'Owner'}:</span>
                <span className="font-semibold text-gray-800 text-sm">{patient.ownerName}</span>
              </div>
              <div>
                <span className="text-gray-400 block">{isBangla ? 'বুকিং কোড' : 'Booking Code'}:</span>
                <span className="font-mono font-semibold text-blue-700">{patient.bookingCode}</span>
              </div>
              <div>
                <span className="text-gray-400 block">{t.date}:</span>
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="font-mono text-xs border rounded px-2 py-1 bg-white"
                />
              </div>
            </div>
          </Card>

          {/* Clinical Findings & Vitals */}
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
              {t.clinicalSection}
            </h3>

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
              <label className="text-xs font-medium text-gray-700 block mb-1">{t.findings}</label>
              <textarea
                rows={2}
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                className="w-full text-sm border rounded-xl p-3 focus:ring-1 focus:ring-blue-500 outline-none"
              />
            </div>
          </Card>

          {/* Medicines (Rx) */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl font-serif font-black text-blue-700">℞</span>
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
                  {t.rxSection}
                </h3>
              </div>
              <Button size="sm" variant="secondary" onClick={handleAddMedicine}>
                {t.addMedicine}
              </Button>
            </div>

            <div className="space-y-3">
              {medicines.map((m, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-blue-700 font-mono">#{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMedicine(idx)}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold"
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
                      />
                    </div>
                    <div>
                      <Input
                        label={t.dosage}
                        value={m.dosage ?? ''}
                        onChange={(e) => handleUpdateMedicine(idx, { dosage: e.target.value })}
                        placeholder="e.g. 1 tab / 2.5ml"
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
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
              {t.adviceSection}
            </h3>

            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1">{t.advice}</label>
              <textarea
                rows={3}
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                className="w-full text-sm border rounded-xl p-3 focus:ring-1 focus:ring-blue-500 outline-none"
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

          {/* Save Action */}
          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              size="lg"
              onClick={handleSavePrescription}
              isLoading={isSubmitting}
              disabled={isSuccess}
            >
              {isSubmitting ? t.saving : t.saveAndIssue}
            </Button>
          </div>
        </div>
      )}

      {/* ── MODE 2: OFFICIAL RX PREVIEW & PRINT PAD ── */}
      {viewMode === 'preview' && (
        <Card className="p-8 border-2 border-gray-300 bg-white text-gray-900 space-y-6 shadow-md print:shadow-none print:border-none">
          {/* Letterhead Header */}
          <div className="border-b-2 border-blue-600 pb-4 flex flex-col sm:flex-row justify-between items-start gap-4">
            <div>
              <h2 className="text-xl font-bold text-blue-900">{vetName}</h2>
              <p className="text-xs text-gray-600">{vet.degrees}</p>
              <div className="mt-1 flex items-center gap-2">
                <Chip
                  variant="status"
                  label={`${t.regNo}: ${vet.bvcRegNo ?? '—'}`}
                  statusType="confirmed"
                />
              </div>
            </div>
            <div className="sm:text-right">
              <div className="font-bold text-sm text-gray-800">{patient.clinicName}</div>
              <div className="text-xs text-gray-500">{patient.clinicPhone}</div>
              <div className="text-xs text-gray-400 font-mono mt-1">Rx #{patient.bookingCode}</div>
            </div>
          </div>

          {/* Patient Details Bar */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-gray-400 block">{isBangla ? 'রোগী' : 'Patient'}:</span>
              <span className="font-bold text-gray-900 text-sm">{patient.petName}</span>
              <span className="text-gray-500 block capitalize">{patient.species}</span>
            </div>
            <div>
              <span className="text-gray-400 block">{isBangla ? 'মালিক' : 'Owner'}:</span>
              <span className="font-semibold text-gray-800">{patient.ownerName}</span>
            </div>
            <div>
              <span className="text-gray-400 block">{isBangla ? 'ওজন / তাপমাত্রা' : 'Weight / Temp'}:</span>
              <span className="font-semibold text-gray-800">{weightKg ? `${weightKg} kg` : '—'} · {temperatureC ? `${temperatureC}°C` : '—'}</span>
            </div>
            <div>
              <span className="text-gray-400 block">{t.date}:</span>
              <span className="font-mono font-semibold text-gray-800">{visitDate}</span>
            </div>
          </div>

          {/* Diagnosis & Findings */}
          <div className="border-b border-gray-200 pb-3 space-y-1 text-xs">
            <span className="font-bold text-gray-700 uppercase tracking-wide">{t.diagnosis}:</span>{' '}
            <span className="font-semibold text-blue-800">{diagnosis}</span>
            {findings && (
              <p className="text-gray-600 mt-1 italic">{findings}</p>
            )}
          </div>

          {/* ℞ Symbol and Medicines Table */}
          <div className="space-y-4">
            <div className="text-4xl font-serif font-black text-blue-900 select-none">
              ℞
            </div>

            <div className="divide-y divide-gray-150 border rounded-xl overflow-hidden">
              <div className="bg-gray-100 text-gray-700 text-xs font-bold px-4 py-2 grid grid-cols-12 gap-2">
                <div className="col-span-1">#</div>
                <div className="col-span-5">{t.medicine}</div>
                <div className="col-span-2">{t.dosage}</div>
                <div className="col-span-2">{t.frequency}</div>
                <div className="col-span-2 text-right">{t.duration}</div>
              </div>

              {medicines.map((m, i) => (
                <div key={i} className="px-4 py-3 text-xs grid grid-cols-12 gap-2 items-center hover:bg-gray-50">
                  <div className="col-span-1 font-bold text-gray-400">{i + 1}</div>
                  <div className="col-span-5">
                    <span className="font-bold text-gray-900 text-sm block">{m.medicine}</span>
                    {m.instructions && (
                      <span className="text-gray-500 italic text-[11px] block mt-0.5">
                        ↳ {m.instructions}
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 font-medium text-gray-700">{m.dosage || '—'}</div>
                  <div className="col-span-2 font-mono text-gray-700">{m.frequency || '—'}</div>
                  <div className="col-span-2 text-right font-medium text-gray-700">
                    {m.duration_days ? `${m.duration_days} days` : '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Advice */}
          {advice && (
            <div className="bg-blue-50/40 border border-blue-200 rounded-xl p-4 text-xs space-y-1">
              <span className="font-bold text-blue-900 uppercase tracking-wide">{t.advice}:</span>
              <p className="text-gray-700 leading-relaxed">{advice}</p>
            </div>
          )}

          {/* Footer: Follow up & Signature */}
          <div className="pt-8 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-end gap-6 text-xs">
            <div>
              {followUpDate && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  <span className="font-bold">{t.followUp}:</span> {followUpDate}
                </div>
              )}
            </div>

            <div className="text-center sm:text-right">
              <div className="w-48 border-b border-gray-400 mb-1" />
              <div className="font-bold text-gray-800">{vetName}</div>
              <div className="text-gray-500 font-mono text-[11px]">{vet.bvcRegNo}</div>
              <div className={`text-xs font-bold mt-1 ${isSuccess ? 'text-green-800' : 'text-red-700'}`}>
                {translate(isSuccess ? 'health:prescription.issued' : 'health:prescription.draft')}
              </div>
            </div>
          </div>

          {/* Print button (hidden during print) */}
          <div className="flex justify-end pt-4 print:hidden">
            <Button variant="primary" size="md" onClick={() => window.print()}>
              🖨️ {t.print}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
