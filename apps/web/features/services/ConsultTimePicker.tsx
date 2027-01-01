'use client';

import React, { useId, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import type { OnlineSlot } from '@pranora/api';
import { formatTime, toDhakaDate } from '../../lib/booking';

interface ConsultTimePickerProps {
  slots: OnlineSlot[];
  now: number;
  value: string | null;
  onChange: (startsAt: string) => void;
}

const CHOICE =
  'min-h-[48px] shrink-0 rounded-xl border px-4 text-base transition disabled:cursor-not-allowed disabled:line-through disabled:opacity-50';
const look = (isChosen: boolean) =>
  isChosen
    ? 'border-stroke-active bg-app-tinted font-semibold text-content-primary'
    : 'border-stroke-medium text-content-primary hover:border-stroke-active';

/** A day, then one of the times the vet sees patients online that day. */
export function ConsultTimePicker({ slots, now, value, onChange }: ConsultTimePickerProps) {
  const { t, isBangla } = useLocale();
  const labelId = useId();
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const coming = slots.filter((slot) => Date.parse(slot.startsAt) > now);
  const dayOf = (slot: OnlineSlot) => toDhakaDate(new Date(slot.startsAt));
  const days = [...new Set(coming.map(dayOf))];
  const day = chosenDay && days.includes(chosenDay) ? chosenDay : days[0];

  return (
    <div role="group" aria-labelledby={labelId} className="space-y-3">
      <div>
        <p id={labelId} className="text-sm font-semibold text-content-primary">
          {t('booking:consult.when')}
        </p>
        <p className="text-sm text-content-secondary">{t('booking:consult.whenHint')}</p>
      </div>
      {days.length === 0 ? (
        <p role="status" className="text-base text-content-primary">
          {t('booking:consult.noTimes')}
        </p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {days.map((date) => (
              <button
                key={date}
                type="button"
                aria-pressed={date === day}
                onClick={() => setChosenDay(date)}
                className={`${CHOICE} ${look(date === day)}`}
              >
                {new Date(`${date}T00:00:00Z`).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  timeZone: 'UTC',
                })}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {coming
              .filter((slot) => dayOf(slot) === day)
              .map((slot) => (
                <button
                  key={slot.startsAt}
                  type="button"
                  disabled={!slot.isAvailable}
                  aria-pressed={slot.startsAt === value}
                  onClick={() => onChange(slot.startsAt)}
                  className={`${CHOICE} ${look(slot.startsAt === value)}`}
                >
                  {formatTime(slot.startsAt, isBangla)}
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
