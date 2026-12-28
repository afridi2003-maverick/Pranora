'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { AlertTriangle, Camera, CheckCircle2, Eye, Siren, Stethoscope, type LucideIcon } from '@pranora/ui';
import type { AIAssessment, AssessmentUrgency } from '@pranora/api';

const URGENCY: Record<AssessmentUrgency, { icon: LucideIcon; tone: string; label: string }> = {
  healthy: { icon: CheckCircle2, tone: 'text-accent', label: 'ai:urgencyHealthy' },
  watch: { icon: Eye, tone: 'text-accent', label: 'ai:urgencyWatch' },
  vet_soon: { icon: Stethoscope, tone: 'text-warning', label: 'ai:urgencyVetSoon' },
  emergency: { icon: Siren, tone: 'text-danger', label: 'ai:urgencyEmergency' },
  unclear: { icon: Camera, tone: 'text-content-secondary', label: 'ai:urgencyUnclear' },
};

const LIKELIHOOD = {
  more_likely: 'ai:likelyMore',
  possible: 'ai:likelyPossible',
  less_likely: 'ai:likelyLess',
} as const;

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-content-primary">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-base text-content-primary">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** What the AI sees, what it could be and how soon a vet is needed. */
export function AssessmentCard({ assessment }: { assessment: AIAssessment }) {
  const { t } = useLocale();
  const { icon: Icon, tone, label } = URGENCY[assessment.urgency];

  return (
    <section className="mt-4 space-y-4 rounded-2xl border border-stroke-subtle bg-app-card p-4">
      <h2 className={`flex items-center gap-2 text-base font-semibold ${tone}`}>
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {t(label)}
      </h2>
      <List title={t('ai:assessmentSeen')} items={assessment.observations} />
      {assessment.causes.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-content-primary">{t('ai:assessmentCauses')}</h3>
          <ul className="mt-1 divide-y divide-stroke-subtle">
            {assessment.causes.map((cause) => (
              <li key={cause.name} className="py-2">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-base font-medium text-content-primary">{cause.name}</span>
                  <span className="text-sm text-content-secondary">{t(LIKELIHOOD[cause.likelihood])}</span>
                </p>
                {cause.why && <p className="text-sm text-content-secondary">{cause.why}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <List title={t('ai:assessmentCare')} items={assessment.homeCare} />
      <List title={t('ai:assessmentWarning')} items={assessment.warningSigns} />
      {assessment.causes.length > 0 && (
        <p className="flex items-start gap-2 text-sm text-content-secondary">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t('ai:assessmentNote')}
        </p>
      )}
    </section>
  );
}
