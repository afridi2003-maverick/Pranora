'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import {
  dayProblem,
  getOnlineHours,
  hoursOverlap,
  saveOnlineHours,
  type OnlineHours,
  type ScheduleRule,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';
import { DayHoursCard } from './DayHoursCard';

const WEEK = [0, 1, 2, 3, 4, 5, 6];

interface OnlineHoursEditorProps {
  /** Null for a clinic owner who is not a vet. */
  vetId: string | null;
  /** The hours at the clinic, to point out a clash. */
  clinicRules: ScheduleRule[];
}

/** The weekly hours a vet takes online consultations. Pet owners can book only inside them. */
export function OnlineHoursEditor({ vetId, clinicRules }: OnlineHoursEditorProps) {
  const { t } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [hours, setHours, loadState] = useLiveData<OnlineHours[]>(
    async (client) => {
      if (!vetId) return [];
      const saved = await getOnlineHours(client, vetId);
      // A day without saved hours is closed; these hours are only a starting point.
      return WEEK.map(
        (weekday) =>
          saved.find((day) => day.weekday === weekday) ?? {
            weekday,
            startTime: '19:00',
            endTime: '21:00',
            slotMinutes: 20,
            isActive: false,
          }
      );
    },
    { empty: [], sample: () => [...demoWork().onlineHours], deps: [vetId] }
  );

  if (!vetId) return <EmptyState title={t('dash-work:doctor.onlinePage.noConsults')} />;

  async function save() {
    const open = hours.filter((day) => day.isActive);
    for (const day of open) {
      const wrong = dayProblem({ ...day, mode: 'slot', capacity: 1 });
      if (!wrong) continue;
      setProblem(
        t(`dash-work:doctor.schedule.problems.${wrong}`, {
          day: t(`dash-work:doctor.schedule.days.${day.weekday}`),
        })
      );
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      if (isLive) await saveOnlineHours(supabase, open);
      else demoWork().onlineHours = hours;
      showToast({ type: 'success', message: t('dash-work:common.saved') });
    } catch {
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    } finally {
      setSaving(false);
    }
  }

  return (
    <LoadGate state={loadState}>
      <div className="space-y-3">
        <p className="text-base text-content-secondary">
          {t('dash-work:doctor.schedule.onlineText')}
        </p>
        {hours.map((day) => {
          const clinicDay = clinicRules.find((rule) => rule.weekday === day.weekday);
          const clashes = clinicDay?.isActive && hoursOverlap(day, clinicDay);
          return (
            <DayHoursCard
              key={day.weekday}
              rule={day}
              note={clashes ? t('dash-work:doctor.schedule.clash') : undefined}
              onChange={(change) =>
                setHours((prev) =>
                  prev.map((d) => (d.weekday === day.weekday ? { ...d, ...change } : d))
                )
              }
            />
          );
        })}
        {problem && (
          <p role="alert" className="text-base text-danger">
            {problem}
          </p>
        )}
        <div className="flex justify-end">
          <Button onClick={save} disabled={saving}>
            {t(`dash-work:doctor.schedule.${saving ? 'saving' : 'save'}`)}
          </Button>
        </div>
      </div>
    </LoadGate>
  );
}
