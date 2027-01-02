import React from 'react';
import { useLocale } from '@pranora/i18n';
import type { UrgencyLevel } from '@pranora/types';
import { DropdownField } from '../../components/DropdownField';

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
    <DropdownField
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
