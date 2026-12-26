import React from 'react';
import type { AIAssessment } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Card, Txt } from '../payments/kit';

const URGENCY = {
  healthy: 'urgencyHealthy',
  watch: 'urgencyWatch',
  vet_soon: 'urgencyVetSoon',
  emergency: 'urgencyEmergency',
  unclear: 'urgencyUnclear',
} as const;
const LIKELY = { more_likely: 'likelyMore', possible: 'likelyPossible', less_likely: 'likelyLess' } as const;

/** What the online AI thinks about the animal, same content as on the web. */
export function AssessmentCard({ assessment }: { assessment: AIAssessment }) {
  const { t } = useLocale();
  const { urgency, observations, causes, homeCare, warningSigns } = assessment;
  const lists = [
    { title: 'assessmentSeen', items: observations },
    { title: 'assessmentCauses', items: causes.map((c) => `${c.name} (${t(`ai:${LIKELY[c.likelihood]}`)}): ${c.why}`) },
    { title: 'assessmentCare', items: homeCare },
    { title: 'assessmentWarning', items: warningSigns },
  ].filter((list) => list.items.length > 0);

  return (
    <Card style={{ marginTop: 12 }}>
      <Txt bold tone={urgency === 'emergency' ? 'dangerText' : 'accent'}>
        {t(`ai:${URGENCY[urgency]}`)}
      </Txt>
      {lists.map(({ title, items }) => (
        <React.Fragment key={title}>
          <Txt size={13} bold>
            {t(`ai:${title}`)}
          </Txt>
          {items.map((item) => (
            <Txt key={item} size={13}>
              • {item}
            </Txt>
          ))}
        </React.Fragment>
      ))}
      {causes.length > 0 && (
        <Txt size={12} tone="textSecondary">
          {t('ai:assessmentNote')}
        </Txt>
      )}
    </Card>
  );
}
