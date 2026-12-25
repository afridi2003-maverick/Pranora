'use client';

import React, { useState } from 'react';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import {
  getDoctorWorkplace,
  getMyClinic,
  getVetSchedule,
  saveScheduleRules,
  addAvailabilityException,
  deleteAvailabilityException,
  type ScheduleRule,
  type AvailabilityException,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState, FilterTabs, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { demoWork } from '../../lib/demoWork';
import { dayProblem } from '../../lib/scheduleRules';
import { CheckField } from './CheckField';
import { NoClinicNotice } from './NoClinicNotice';
import { SelectField } from './SelectField';

/** Offered for a day that has no saved hours yet. */
const startingHours = (weekday: number, locationId: string): ScheduleRule => ({
  weekday,
  startTime: '09:00',
  endTime: '18:00',
  mode: 'slot',
  slotMinutes: 20,
  capacity: 1,
  maxSerials: null,
  locationId,
  isActive: false,
});

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const SLOT_MINUTES = [15, 20, 30, 45, 60];

interface ScheduleData {
  locationId: string | null;
  /** Set for a vet at someone else's clinic, who changes only their own hours. */
  vetId?: string | null;
  rules: ScheduleRule[];
  exceptions: AvailabilityException[];
}

export function VetScheduleManager() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'weekly' | 'holidays'>('weekly');
  const [{ locationId, vetId, rules, exceptions }, setData, loadState] = useLiveData<ScheduleData>(
    async (client) => {
      const clinic = await getMyClinic(client, readBusinessChoice('clinic'));
      const employed = clinic ? null : await getDoctorWorkplace(client, user!.id);
      const locationId = clinic?.location.id ?? employed?.locationId;
      if (!locationId) return { locationId: null, rules: [], exceptions: [] };
      const vetId = employed?.vetId ?? null;
      const saved = await getVetSchedule(client, locationId, vetId);
      return {
        locationId,
        vetId,
        // A day without a saved rule is closed; the hours are only a starting point.
        rules: WEEK.map((weekday) => {
          const found = saved.rules.find((r) => r.weekday === weekday);
          return found ? { ...found, isActive: true } : startingHours(weekday, locationId);
        }),
        exceptions: saved.exceptions,
      };
    },
    {
      empty: { locationId: null, rules: [], exceptions: [] },
      sample: () => {
        const { workplace, rules, exceptions } = demoWork();
        return {
          locationId: workplace.locationId,
          rules: [...rules],
          exceptions: [...exceptions],
        };
      },
    }
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayNote, setHolidayNote] = useState('');

  const updateRule = (weekday: number, change: Partial<ScheduleRule>) =>
    setData((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.weekday === weekday ? { ...r, ...change } : r)),
    }));

  function showExceptions(next: AvailabilityException[]) {
    if (!isLive) demoWork().exceptions = next;
    setData((prev) => ({ ...prev, exceptions: next }));
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setProblem(null);
    try {
      await action();
      showToast({ type: 'success', message: t('dash-work:common.saved') });
    } catch {
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    } finally {
      setSaving(false);
    }
  }

  function saveWeek() {
    if (!locationId) return;
    const open = rules.filter((r) => r.isActive);
    for (const rule of open) {
      const wrong = dayProblem(rule);
      if (!wrong) continue;
      setProblem(
        t(`dash-work:doctor.schedule.problems.${wrong}`, {
          day: t(`dash-work:doctor.schedule.days.${rule.weekday}`),
        })
      );
      return;
    }
    void run(async () => {
      if (isLive) await saveScheduleRules(supabase, { locationId, vetId, rules: open });
      else demoWork().rules = rules;
    });
  }

  function addHoliday(event: React.FormEvent) {
    event.preventDefault();
    if (!holidayDate || !locationId) return;
    if (holidayDate < toDhakaDate(new Date())) {
      setProblem(t('dash-work:doctor.schedule.pastHoliday'));
      return;
    }
    const note = holidayNote.trim();
    void run(async () => {
      const saved = isLive
        ? await addAvailabilityException(supabase, {
            locationId,
            vetId,
            date: holidayDate,
            isClosed: true,
            note,
          })
        : null;
      const added: AvailabilityException = {
        id: saved?.id ?? `demo-holiday-${Date.now()}`,
        locationId,
        date: holidayDate,
        isClosed: true,
        note: note || null,
      };
      showExceptions(
        [...exceptions.filter((x) => x.date !== holidayDate), added].sort((a, b) =>
          a.date.localeCompare(b.date)
        )
      );
      setHolidayDate('');
      setHolidayNote('');
    });
  }

  const removeHoliday = (id: string) =>
    run(async () => {
      if (isLive) await deleteAvailabilityException(supabase, id);
      showExceptions(exceptions.filter((x) => x.id !== id));
    });

  return (
    <>
      <PageHeading
        title={t('dash-work:doctor.schedule.title')}
        text={t('dash-work:doctor.schedule.text')}
      />
      <LoadGate state={loadState}>
        {!locationId ? (
          <NoClinicNotice />
        ) : (
          <>
            <FilterTabs
              label={t('dash-work:doctor.schedule.filter')}
              value={tab}
              onChange={(value) => {
                setProblem(null);
                setTab(value);
              }}
              options={(['weekly', 'holidays'] as const).map((value) => ({
                value,
                label: t(`dash-work:doctor.schedule.${value}`),
              }))}
            />
            {tab === 'weekly' ? (
              <div className="space-y-3">
                {rules.map((rule) => (
                  <DayCard
                    key={rule.weekday}
                    rule={rule}
                    onChange={(change) => updateRule(rule.weekday, change)}
                  />
                ))}
                {problem && (
                  <p role="alert" className="text-base text-danger">
                    {problem}
                  </p>
                )}
                <div className="flex justify-end">
                  <Button onClick={saveWeek} disabled={saving}>
                    {t(`dash-work:doctor.schedule.${saving ? 'saving' : 'save'}`)}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Card className="p-4 border-stroke-subtle">
                  <form onSubmit={addHoliday} className="space-y-4">
                    <h2 className="text-lg font-bold text-content-primary">
                      {t('dash-work:doctor.schedule.addHoliday')}
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label={t('dash-work:doctor.schedule.date')}
                        type="date"
                        required
                        min={toDhakaDate(new Date())}
                        error={problem ?? undefined}
                        value={holidayDate}
                        onChange={(e) => setHolidayDate(e.target.value)}
                      />
                      <Input
                        label={t('dash-work:doctor.schedule.reason')}
                        maxLength={255}
                        value={holidayNote}
                        onChange={(e) => setHolidayNote(e.target.value)}
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" disabled={saving}>
                        {t('dash-work:doctor.schedule.addHoliday')}
                      </Button>
                    </div>
                  </form>
                </Card>
                {exceptions.length === 0 ? (
                  <EmptyState title={t('dash-work:doctor.schedule.noHolidays')} />
                ) : (
                  <ul className="space-y-3">
                    {exceptions.map((day) => (
                      <li key={day.id ?? day.date}>
                        <Card className="p-4 border-stroke-subtle flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-base font-semibold text-content-primary">
                              {formatDate(`${day.date}T00:00:00`, locale)}
                            </p>
                            <p className="text-sm text-content-secondary break-words">
                              {day.note || t('dash-work:doctor.schedule.noReason')}
                            </p>
                          </div>
                          {day.id && (
                            <Button
                              variant="ghost"
                              className="text-danger"
                              disabled={saving}
                              onClick={() => removeHoliday(day.id!)}
                            >
                              {t('dash-work:doctor.schedule.remove')}
                            </Button>
                          )}
                        </Card>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
      </LoadGate>
    </>
  );
}

function DayCard({
  rule,
  onChange,
}: {
  rule: ScheduleRule;
  onChange: (change: Partial<ScheduleRule>) => void;
}) {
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
          <SelectField
            label={t('dash-work:doctor.schedule.mode')}
            value={rule.mode}
            onChange={(mode) => onChange({ mode, maxSerials: mode === 'serial' ? 40 : null })}
            options={(['slot', 'serial'] as const).map((value) => ({
              value,
              label: t(`dash-work:doctor.schedule.modes.${value}`),
            }))}
          />
          {rule.mode === 'slot' ? (
            <>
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
              <Input
                label={t('dash-work:doctor.schedule.capacity')}
                type="number"
                min={1}
                max={10}
                value={rule.capacity || ''}
                onChange={(e) => onChange({ capacity: Number(e.target.value) })}
              />
            </>
          ) : (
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
    </Card>
  );
}
