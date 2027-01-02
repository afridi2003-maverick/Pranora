import React from 'react';
import { useLocale } from '@pranora/i18n';
import type { UrgencyLevel } from '@pranora/types';
import { SelectField } from '../provider/SelectField';

export type UrgencyChoice = UrgencyLevel | 'all';
const CHOICES: UrgencyChoice[] = ['all', 'critical', 'high', 'medium', 'low'];

export function UrgencySelect({
  value,
  onChange,
}: {
  value: UrgencyChoice;
  onChange: (value: UrgencyChoice) => void;
}) {
  const { t } = useLocale();
  return (
    <SelectField
      label={t('dash-admin:rescue.urgency')}
      value={value}
      onChange={onChange}
      options={CHOICES.map((choice) => ({
        value: choice,
        label:
          choice === 'all'
            ? t('dash-admin:rescue.anyUrgency')
            : t(`dash-work:rescuer.urgency.${choice}`),
      }))}
    />
  );
}
