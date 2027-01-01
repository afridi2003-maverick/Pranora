'use client';

import React from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Card, Input } from '@pranora/ui';
import type { OnlineHours, ScheduleRule } from '@pranora/api';
import { CheckField } from './CheckField';
import { SelectField } from './SelectField';

const SLOT_MINUTES = [15, 20, 30, 45, 60];

/** Online hours have no mode: one patient at a time, always at a set time. */
type DayHours = OnlineHours & Partial<Pick<ScheduleRule, 'mode' | 'capacity' | 'maxSerials'>>;

interface DayHoursCardProps {
  rule: DayHours;
  onChange: (change: Partial<ScheduleRule>) => void;
  /** A line under the hours, such as a clash with other hours. */
  note?: string;
}

/** The hours of one weekday, at the clinic or online. */
export function DayHoursCard({ rule, onChange, note }: DayHoursCardProps) {
  const { t, locale } = useLocale();
  const isOpen = rule.isActive ?? true;
  return (
    <Card className="p-4 border-stroke-subtle space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-base font-semibold text-content-primary">
          {t(`dash-work:doctor.schedule.days.${rule.weekday}`)}
        </h2>
        <CheckField
          label={t('dash-work:doctor.schedule.open')}
          checked={isOpen}
          onChange={(checked) => onChange({ isActive: checked })}
        />
      </div>
      {isOpen ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Input
            label={t('dash-work:doctor.schedule.start')}
            type="time"
            value={rule.startTime.slice(0, 5)}
            onChange={(e) => onChange({ startTime: e.target.value })}
          />
          <Input
            label={t('dash-work:doctor.schedule.end')}
            type="time"
            value={rule.endTime.slice(0, 5)}
            onChange={(e) => onChange({ endTime: e.target.value })}
          />
          {rule.mode && (
            <SelectField
              label={t('dash-work:doctor.schedule.mode')}
              value={rule.mode}
              onChange={(mode) => onChange({ mode, maxSerials: mode === 'serial' ? 40 : null })}
              options={(['slot', 'serial'] as const).map((value) => ({
                value,
                label: t(`dash-work:doctor.schedule.modes.${value}`),
              }))}
            />
          )}
          {rule.mode !== 'serial' && (
            <SelectField
              label={t('dash-work:doctor.schedule.slotLength')}
              value={String(rule.slotMinutes)}
              onChange={(value) => onChange({ slotMinutes: Number(value) })}
              options={[...new Set([...SLOT_MINUTES, rule.slotMinutes])]
                .sort((a, b) => a - b)
                .map((minutes) => ({
                  value: String(minutes),
                  label: t('dash-work:doctor.schedule.minutes', {
                    count: formatNumber(minutes, locale),
                  }),
                }))}
            />
          )}
          {rule.mode === 'slot' && (
            <Input
              label={t('dash-work:doctor.schedule.capacity')}
              type="number"
              min={1}
              max={10}
              value={rule.capacity || ''}
              onChange={(e) => onChange({ capacity: Number(e.target.value) })}
            />
          )}
          {rule.mode === 'serial' && (
            <Input
              label={t('dash-work:doctor.schedule.maxSerials')}
              type="number"
              min={1}
              max={200}
              value={rule.maxSerials || ''}
              onChange={(e) => onChange({ maxSerials: Number(e.target.value) })}
            />
          )}
        </div>
      ) : (
        <p className="text-base text-content-secondary">
          {t('dash-work:doctor.schedule.closedDay')}
        </p>
      )}
      {isOpen && note && <p className="text-sm text-warning">{note}</p>}
    </Card>
  );
}
