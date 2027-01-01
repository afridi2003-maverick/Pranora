'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Hospital, Video } from '@pranora/ui';
import { getOnlineHours, getVetSchedule, type DoctorWorkplace } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { formatTime, toDhakaDate } from '../../lib/booking';
import { demoWork } from '../../lib/demoWork';

interface Hours {
  startTime: string;
  endTime: string;
}

interface DaySchedule {
  offline: Hours | null;
  online: Hours | null;
}

/** When the doctor sees patients today, at the clinic and online. */
export function TodayHours({ workplace, today }: { workplace: DoctorWorkplace; today: Date }) {
  const { t, locale, isBangla } = useLocale();
  const date = toDhakaDate(today);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();

  const [{ offline, online }, , loadState] = useLiveData<DaySchedule>(
    async (client) => {
      const { locationId, ownedProviderId, vetId } = workplace;
      const [clinic, onlineDays] = await Promise.all([
        locationId ? getVetSchedule(client, locationId, ownedProviderId ? null : vetId) : null,
        vetId ? getOnlineHours(client, vetId) : [],
      ]);
      const isDayOff = clinic?.exceptions.some((day) => day.isClosed && day.date === date);
      if (isDayOff) return { offline: null, online: null };
      return {
        offline: clinic?.rules.find((day) => day.weekday === weekday) ?? null,
        online: onlineDays.find((day) => day.weekday === weekday) ?? null,
      };
    },
    {
      empty: { offline: null, online: null },
      sample: () => {
        const { rules, onlineHours, exceptions } = demoWork();
        if (exceptions.some((day) => day.date === date)) return { offline: null, online: null };
        const open = (day: { weekday: number; isActive?: boolean }) =>
          day.weekday === weekday && day.isActive;
        return { offline: rules.find(open) ?? null, online: onlineHours.find(open) ?? null };
      },
      deps: [workplace, date],
    }
  );
  const clock = (time: string) => formatTime(`${date}T${time.slice(0, 5)}:00+06:00`, isBangla);

  return (
    <LoadGate state={loadState}>
      <Card className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-stroke-subtle p-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {(
            [
              ['offline', offline, Hospital],
              ['online', online, Video],
            ] as const
          ).map(([kind, hours, Icon]) => (
            <div key={kind}>
              <dt className="flex items-center gap-2 text-sm text-content-secondary">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t(`dash-work:doctor.hours.${kind}`)}
              </dt>
              <dd className="text-base font-semibold tabular-nums text-content-primary">
                {hours
                  ? `${clock(hours.startTime)} – ${clock(hours.endTime)}`
                  : t('dash-work:doctor.hours.closed')}
              </dd>
            </div>
          ))}
        </dl>
        <Link
          href={`/${locale}/provider/schedule`}
          className="inline-flex min-h-[48px] items-center text-base font-semibold text-accent underline-offset-4 hover:underline"
        >
          {t('dash-work:doctor.hours.change')}
        </Link>
      </Card>
    </LoadGate>
  );
}
