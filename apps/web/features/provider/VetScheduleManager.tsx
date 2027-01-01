'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatDate, useLocale } from '@pranora/i18n';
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
import { dayProblem } from '@pranora/api';
import { DayHoursCard } from './DayHoursCard';
import { NoClinicNotice } from './NoClinicNotice';
import { OnlineHoursEditor } from './OnlineHoursEditor';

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

interface ScheduleData {
  locationId: string | null;
  /** The signed-in person's own vet profile, whose online hours they set. */
  ownVetId: string | null;
  /** Set for a vet at someone else's clinic, who changes only their own hours. */
  vetId?: string | null;
  rules: ScheduleRule[];
  exceptions: AvailabilityException[];
}

export function VetScheduleManager() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'weekly' | 'online' | 'holidays'>(
    useSearchParams()?.get('tab') === 'online' ? 'online' : 'weekly'
  );
  const [{ locationId, ownVetId, vetId, rules, exceptions }, setData, loadState] =
    useLiveData<ScheduleData>(
      async (client) => {
        const [clinic, workplace] = await Promise.all([
          getMyClinic(client, readBusinessChoice('clinic')),
          getDoctorWorkplace(client, user!.id),
        ]);
        const ownVetId = workplace?.vetId ?? null;
        const employed = clinic ? null : workplace;
        const locationId = clinic?.location.id ?? employed?.locationId;
        if (!locationId) return { locationId: null, ownVetId, rules: [], exceptions: [] };
        const vetId = employed?.vetId ?? null;
        const saved = await getVetSchedule(client, locationId, vetId);
        return {
          locationId,
          ownVetId,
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
        empty: { locationId: null, ownVetId: null, rules: [], exceptions: [] },
        sample: () => {
          const { workplace, rules, exceptions } = demoWork();
          return {
            locationId: workplace.locationId,
            ownVetId: workplace.vetId,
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
        <FilterTabs
          label={t('dash-work:doctor.schedule.filter')}
          value={tab}
          onChange={(value) => {
            setProblem(null);
            setTab(value);
          }}
          options={(['weekly', 'online', 'holidays'] as const).map((value) => ({
            value,
            label: t(`dash-work:doctor.schedule.${value}`),
          }))}
        />
        {tab === 'online' ? (
          <OnlineHoursEditor vetId={ownVetId} clinicRules={rules} />
        ) : !locationId ? (
          <NoClinicNotice />
        ) : tab === 'weekly' ? (
          <div className="space-y-3">
            {rules.map((rule) => (
              <DayHoursCard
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
                          {formatDate(day.date, locale)}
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
      </LoadGate>
    </>
  );
}
