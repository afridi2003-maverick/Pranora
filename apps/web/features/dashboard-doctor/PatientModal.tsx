'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber, formatPetAge, useLocale } from '@pranora/i18n';
import { Modal } from '@pranora/ui';
import { getDoctorPatient, type DoctorPatient } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { formatDateTime } from '../../lib/booking';
import { demoPatient } from '../../lib/demoWork';

/** The appointment the patient was opened from. */
export interface PatientVisit {
  kind: 'online' | 'offline';
  at: string | null;
  ownerName: string | null;
  ownerPhone?: string | null;
  problem: string | null;
  /** The prescription page for this visit, once one can be written. */
  prescribeHref?: string;
}

/** Dates without a time, so they never shift by a day with the time zone. */
const formatDay = (day: string, isBangla: boolean) =>
  new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

interface PatientModalProps {
  petId: string;
  visit?: PatientVisit;
  onClose: () => void;
}

export function PatientModal({ petId, visit, onClose }: PatientModalProps) {
  const { t, locale, isBangla } = useLocale();
  const { roles, isLive } = useSession();
  // The database hides medical history from anyone else, so say so instead of "no records".
  const isVet = !isLive || roles.some((r) => r.role === 'vet' && r.status === 'verified');

  const [patient, , loadState] = useLiveData<DoctorPatient | null>(
    (client) => getDoctorPatient(client, petId),
    { empty: null, sample: () => demoPatient(petId), deps: [petId] }
  );

  return (
    <Modal isOpen onClose={onClose} title={patient?.name ?? t('dash-work:doctor.patient.title')}>
      <LoadGate state={loadState}>
        {!patient ? (
          <p className="text-content-primary">{t('dash-work:doctor.patient.notTreating')}</p>
        ) : (
          <div className="space-y-6">
            {visit && (
              <section className="space-y-3 rounded-xl bg-app-tinted p-4">
                <h3 className="font-bold text-content-primary">
                  {t(`dash-work:doctor.patient.${visit.kind}`)}
                </h3>
                <dl className="grid grid-cols-2 gap-4 text-base">
                  <Fact
                    label={t('dash-work:doctor.patient.time')}
                    value={
                      visit.at ? formatDateTime(visit.at, isBangla) : t('dash-work:doctor.noTime')
                    }
                  />
                  <Fact
                    label={t('dash-work:doctor.patient.owner')}
                    value={visit.ownerName || '—'}
                  />
                  {visit.ownerPhone && (
                    <Fact
                      label={t('dash-work:doctor.patient.phone')}
                      value={
                        <a
                          href={`tel:${visit.ownerPhone}`}
                          className="inline-flex min-h-[48px] items-center text-accent underline-offset-4 hover:underline"
                        >
                          {visit.ownerPhone}
                        </a>
                      }
                    />
                  )}
                  <div className="col-span-2">
                    <Fact
                      label={t('dash-work:doctor.patient.problem')}
                      value={visit.problem || t('dash-work:doctor.patient.none')}
                    />
                  </div>
                </dl>
                {visit.prescribeHref && (
                  <Link
                    href={visit.prescribeHref}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-btn-primary px-6 font-medium text-btn-primary-text hover:opacity-90"
                  >
                    {t('dash-work:doctor.actions.prescribe')}
                  </Link>
                )}
              </section>
            )}
            <dl className="grid grid-cols-2 gap-4 text-base">
              <Fact label={t('pets:fields.species')} value={t(`pets:species.${patient.species}`)} />
              <Fact label={t('pets:fields.gender')} value={t(`pets:gender.${patient.gender}`)} />
              <Fact
                label={t('dash-work:doctor.patient.age')}
                value={patient.dateOfBirth ? formatPetAge(patient.dateOfBirth, locale) : '—'}
              />
              <Fact
                label={t('dash-work:doctor.patient.weight')}
                value={
                  patient.weightKg == null
                    ? '—'
                    : t('dash-work:doctor.patient.weightKg', {
                        weight: formatNumber(patient.weightKg, locale),
                      })
                }
              />
              <div className="col-span-2">
                <Fact
                  label={t('dash-work:doctor.patient.allergies')}
                  value={patient.allergies || t('dash-work:doctor.patient.none')}
                />
              </div>
            </dl>

            {!isVet ? (
              <p className="text-base text-content-secondary">
                {t('dash-work:doctor.patient.vetOnly')}
              </p>
            ) : (
              <>
                <section className="space-y-3">
                  <h3 className="font-bold text-content-primary">
                    {t('dash-work:doctor.patient.history')}
                  </h3>
                  {patient.records.length === 0 && (
                    <p className="text-base text-content-secondary">
                      {t('dash-work:doctor.patient.noHistory')}
                    </p>
                  )}
                  <ul className="space-y-3">
                    {patient.records.map((record) => (
                      <li
                        key={record.id}
                        className="p-3 rounded-xl bg-app-elevated text-base space-y-1 break-words"
                      >
                        <p className="font-semibold text-content-primary">
                          {formatDay(record.visit_date, isBangla)}
                          {record.vet &&
                            ` · ${(isBangla ? record.vet.name_bn : record.vet.name_en) ?? record.vet.name_en}`}
                        </p>
                        {[record.diagnosis, record.findings, record.treatment, record.notes]
                          .filter(Boolean)
                          .map((text, i) => (
                            <p key={i} className="text-content-primary">
                              {text}
                            </p>
                          ))}
                        {!!record.prescriptions?.length && (
                          <p className="text-content-secondary">
                            {t('dash-work:doctor.patient.prescriptions')}:{' '}
                            {record.prescriptions
                              .map((p) =>
                                [p.medicine, p.dosage, p.frequency].filter(Boolean).join(' ')
                              )
                              .join(', ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="space-y-3">
                  <h3 className="font-bold text-content-primary">
                    {t('dash-work:doctor.patient.vaccines')}
                  </h3>
                  {patient.vaccinations.length === 0 && (
                    <p className="text-base text-content-secondary">
                      {t('dash-work:doctor.patient.noVaccines')}
                    </p>
                  )}
                  <ul className="divide-y divide-stroke-subtle text-base">
                    {patient.vaccinations.map((vaccine) => (
                      <li key={vaccine.id} className="py-2 flex flex-wrap justify-between gap-2">
                        <span className="text-content-primary">{vaccine.name}</span>
                        <span className="text-content-secondary">
                          {vaccine.given_date
                            ? t('dash-work:doctor.patient.given', {
                                date: formatDay(vaccine.given_date, isBangla),
                              })
                            : vaccine.due_date &&
                              t('dash-work:doctor.patient.due', {
                                date: formatDay(vaccine.due_date, isBangla),
                              })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
          </div>
        )}
      </LoadGate>
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-content-secondary">{label}</dt>
      <dd className="font-semibold text-content-primary break-words">{value}</dd>
    </div>
  );
}
