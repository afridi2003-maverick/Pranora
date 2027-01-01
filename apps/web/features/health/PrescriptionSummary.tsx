import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import type { MedicalRecordRow } from '@pranora/api';

/** An issued prescription in a few lines: the diagnosis, each medicine and the advice. */
export function PrescriptionSummary({ record }: { record: MedicalRecordRow }) {
  const { t, locale } = useLocale();
  return (
    <section className="w-full space-y-2 rounded-xl bg-app-elevated p-4 text-base break-words">
      <h4 className="font-bold text-content-primary">
        {t('dash-work:doctor.callPrescription.title')}
      </h4>
      <p className="font-semibold text-content-primary">{record.diagnosis}</p>
      {record.findings && (
        <p className="whitespace-pre-line text-content-secondary">{record.findings}</p>
      )}
      <ul className="list-disc space-y-1 pl-5 text-content-primary">
        {record.prescriptions?.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">{item.medicine}</span>
            {[
              item.dosage,
              item.frequency,
              item.duration_days &&
                t('health:prescription.days', { n: formatNumber(item.duration_days, locale) }),
              item.instructions,
            ]
              .filter(Boolean)
              .map((part) => ` · ${part}`)
              .join('')}
          </li>
        ))}
      </ul>
      {record.notes && <p className="whitespace-pre-line text-content-secondary">{record.notes}</p>}
    </section>
  );
}
