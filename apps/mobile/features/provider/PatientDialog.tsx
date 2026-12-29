import React from 'react';
import { ScrollView } from 'react-native';
import { getDoctorPatient, type DoctorPatient } from '@pranora/api';
import { formatDate, formatNumber, formatPetAge, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Btn, Card, Dialog, Row, Txt } from '../payments/kit';

/** Date-only values are read at noon, so no time zone moves them to another day. */
const noon = (day: string) => `${day.slice(0, 10)}T12:00:00`;

/** The pet of a visit: its details, medical history and vaccines. */
export function PatientDialog({ petId, onClose }: { petId: string; onClose: () => void }) {
  const { t, locale, isBangla } = useLocale();
  const { roles } = useSession();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:doctor.patient.${key}`, params);
  // The database hides medical history from anyone else, so say so instead of "no records"
  const isVet = roles.some((r) => r.role === 'vet' && r.status === 'verified');
  const [patient, state] = useLiveData<DoctorPatient | null>(
    (client) => getDoctorPatient(client, petId),
    { empty: null, sample: null, deps: [petId] }
  );

  return (
    <Dialog title={patient?.name ?? text('title')} onClose={onClose}>
      <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 12 }}>
        <LoadGate state={state}>
          {!patient ? (
            <Txt>{text('notTreating')}</Txt>
          ) : (
            <>
              <Row label={t('pets:fields.species')} value={t(`pets:species.${patient.species}`)} />
              <Row label={t('pets:fields.gender')} value={t(`pets:gender.${patient.gender}`)} />
              <Row
                label={text('age')}
                value={patient.dateOfBirth ? formatPetAge(patient.dateOfBirth, locale) : '—'}
              />
              <Row
                label={text('weight')}
                value={
                  patient.weightKg == null
                    ? '—'
                    : text('weightKg', { weight: formatNumber(patient.weightKg, locale) })
                }
              />
              <Row label={text('allergies')} value={patient.allergies || text('none')} />
              {!isVet ? (
                <Txt tone="textSecondary">{text('vetOnly')}</Txt>
              ) : (
                <>
                  <Txt bold>{text('history')}</Txt>
                  {patient.records.length === 0 && (
                    <Txt tone="textSecondary">{text('noHistory')}</Txt>
                  )}
                  {patient.records.map((record) => (
                    <Card key={record.id}>
                      <Txt bold>
                        {[
                          formatDate(noon(record.visit_date), locale),
                          (isBangla && record.vet?.name_bn) || record.vet?.name_en,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Txt>
                      <Txt>
                        {[record.diagnosis, record.findings, record.treatment, record.notes]
                          .filter(Boolean)
                          .join('\n')}
                      </Txt>
                      {!!record.prescriptions?.length && (
                        <Txt tone="textSecondary">
                          {`${text('prescriptions')}: ${record.prescriptions
                            .map((p) =>
                              [p.medicine, p.dosage, p.frequency].filter(Boolean).join(' ')
                            )
                            .join(', ')}`}
                        </Txt>
                      )}
                    </Card>
                  ))}
                  <Txt bold>{text('vaccines')}</Txt>
                  {patient.vaccinations.length === 0 && (
                    <Txt tone="textSecondary">{text('noVaccines')}</Txt>
                  )}
                  {patient.vaccinations.map((vaccine) => (
                    <Row
                      key={vaccine.id}
                      label={vaccine.name}
                      value={
                        vaccine.given_date
                          ? text('given', { date: formatDate(noon(vaccine.given_date), locale) })
                          : vaccine.due_date
                            ? text('due', { date: formatDate(noon(vaccine.due_date), locale) })
                            : '—'
                      }
                    />
                  ))}
                </>
              )}
            </>
          )}
        </LoadGate>
      </ScrollView>
      <Btn kind="secondary" label={t('admin:actions.close')} onPress={onClose} />
    </Dialog>
  );
}
