import React, { useState } from 'react';
import { View } from 'react-native';
import { formatDate, formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  addAvailabilityException,
  dayProblem,
  deleteAvailabilityException,
  getDoctorWorkplace,
  getMyClinic,
  getVetSchedule,
  saveScheduleRules,
  type AvailabilityException,
  type ScheduleRule,
} from '@pranora/api';
import { BusinessPicker } from '../../components/BusinessPicker';
import { EmptyCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { toDhakaDate } from '../../lib/booking';
import { readBusinessChoice } from '../../lib/businessChoice';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Choices, Notice, Page, Txt } from '../payments/kit';
import { NoClinicNotice } from './NoClinicNotice';

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const SLOT_MINUTES = ['15', '20', '30', '45', '60'] as const;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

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

interface ScheduleData {
  locationId: string | null;
  /** Set for a vet at someone else's clinic, who changes only their own hours. */
  vetId: string | null;
  rules: ScheduleRule[];
  exceptions: AvailabilityException[];
}
const NO_SCHEDULE: ScheduleData = { locationId: null, vetId: null, rules: [], exceptions: [] };
const SAMPLE_SCHEDULE: ScheduleData = {
  ...NO_SCHEDULE,
  locationId: 'loc-dhaka-mirpur',
  rules: WEEK.map((weekday) => ({ ...startingHours(weekday, 'loc-dhaka-mirpur'), isActive: weekday !== 5 })),
};

/** Whole numbers typed with Bangla or English digits. An empty field is not a number. */
const toWhole = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : NaN);
const shown = (value: number | null | undefined) => (value == null || Number.isNaN(value) ? '' : String(value));

export function VetScheduleScreen() {
  return (
    <BusinessPicker kind="clinic">
      <VetSchedule />
    </BusinessPicker>
  );
}

function VetSchedule() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [tab, setTab] = useState<'weekly' | 'holidays'>('weekly');
  const [{ locationId, vetId, rules: savedRules, exceptions }, state] = useLiveData<ScheduleData>(
    async (client) => {
      const clinic = await getMyClinic(client, await readBusinessChoice('clinic'));
      const employed = clinic ? null : await getDoctorWorkplace(client, user!.id);
      const place = clinic?.location.id ?? employed?.locationId;
      if (!place) return NO_SCHEDULE;
      const vet = employed?.vetId ?? null;
      const saved = await getVetSchedule(client, place, vet);
      return {
        locationId: place,
        vetId: vet,
        // A day without a saved rule is closed; the hours are only a starting point
        rules: WEEK.map((weekday) => {
          const found = saved.rules.find((rule) => rule.weekday === weekday);
          if (!found) return startingHours(weekday, place);
          return {
            ...found,
            startTime: found.startTime.slice(0, 5),
            endTime: found.endTime.slice(0, 5),
            isActive: true,
          };
        }),
        exceptions: saved.exceptions,
      };
    },
    { empty: NO_SCHEDULE, sample: SAMPLE_SCHEDULE }
  );
  /** Kept apart from the saved hours, so a reload in the background does not undo them. */
  const [edits, setEdits] = useState<Record<number, Partial<ScheduleRule>>>({});
  const rules = savedRules.map((rule) => ({ ...rule, ...edits[rule.weekday] }));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayNote, setHolidayNote] = useState('');

  const text = (key: string, params?: Record<string, string | number>) =>
    t(`dash-work:doctor.schedule.${key}`, params);
  const dayName = (weekday: number) => text(`days.${weekday}`);
  const edit = (weekday: number, change: Partial<ScheduleRule>) =>
    setEdits((prev) => ({ ...prev, [weekday]: { ...prev[weekday], ...change } }));

  const run = async (change: Parameters<LiveState['save']>[0]): Promise<boolean> => {
    setSaving(true);
    setNotice(null);
    const { error } = await state.save(change);
    setSaving(false);
    setNotice(error ?? t('dash-work:common.saved'));
    return !error;
  };

  const saveWeek = async () => {
    if (!locationId) return;
    const open = rules
      .filter((rule) => rule.isActive)
      .map((rule) => ({
        ...rule,
        startTime: toAsciiDigits(rule.startTime.trim()),
        endTime: toAsciiDigits(rule.endTime.trim()),
      }));
    for (const rule of open) {
      const problem = TIME.test(rule.startTime) && TIME.test(rule.endTime) ? dayProblem(rule) : 'noTimes';
      if (problem) {
        setNotice(text(`problems.${problem}`, { day: dayName(rule.weekday) }));
        return;
      }
    }
    if (await run(async (client) => void (await saveScheduleRules(client, { locationId, vetId, rules: open })))) {
      setEdits({});
    }
  };

  const addHoliday = async () => {
    if (!locationId) return;
    const date = toAsciiDigits(holidayDate.trim());
    // Reading the date back refuses days that do not exist, such as 2027-02-30
    const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
    const isReal = !Number.isNaN(time) && new Date(time).toISOString().startsWith(date);
    if (!isReal || date < toDhakaDate(Date.now())) {
      setNotice(text('pastHoliday'));
      return;
    }
    const note = holidayNote.trim() || undefined;
    const saved = await run(
      async (client) =>
        void (await addAvailabilityException(client, { locationId, vetId, date, isClosed: true, note }))
    );
    if (!saved) return;
    setHolidayDate('');
    setHolidayNote('');
  };

  return (
    <Page title={text('title')} subtitle={text('text')}>
      <LoadGate state={state}>
        {!locationId ? (
          <NoClinicNotice />
        ) : (
          <>
            <Choices
              value={tab}
              onChange={(value) => {
                setNotice(null);
                setTab(value);
              }}
              options={[
                { id: 'weekly', label: text('weekly') },
                { id: 'holidays', label: text('holidays') },
              ]}
            />

            {tab === 'weekly' &&
              rules.map((rule) => (
                <Card key={rule.weekday}>
                  <Txt size={16} bold>{dayName(rule.weekday)}</Txt>
                  <Choices<'open' | 'closed'>
                    value={rule.isActive ? 'open' : 'closed'}
                    onChange={(value) => edit(rule.weekday, { isActive: value === 'open' })}
                    options={[
                      { id: 'open', label: text('open') },
                      { id: 'closed', label: text('closedDay') },
                    ]}
                  />
                  {rule.isActive && (
                    <>
                      <View style={{ flexDirection: 'row', gap: 12 }}>
                        <View style={{ flex: 1 }}>
                          <AuthField
                            label={text('start')}
                            placeholder="09:00"
                            maxLength={5}
                            value={rule.startTime}
                            onChangeText={(startTime) => edit(rule.weekday, { startTime })}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <AuthField
                            label={text('end')}
                            placeholder="18:00"
                            maxLength={5}
                            value={rule.endTime}
                            onChangeText={(endTime) => edit(rule.weekday, { endTime })}
                          />
                        </View>
                      </View>
                      <Txt size={13} bold>{text('mode')}</Txt>
                      <Choices<'slot' | 'serial'>
                        value={rule.mode}
                        onChange={(mode) =>
                          edit(rule.weekday, { mode, maxSerials: mode === 'serial' ? (rule.maxSerials ?? 40) : null })
                        }
                        options={[
                          { id: 'slot', label: text('modes.slot') },
                          { id: 'serial', label: text('modes.serial') },
                        ]}
                      />
                      {rule.mode === 'slot' ? (
                        <>
                          <Txt size={13} bold>{text('slotLength')}</Txt>
                          <Choices<string>
                            value={String(rule.slotMinutes)}
                            onChange={(value) => edit(rule.weekday, { slotMinutes: Number(value) })}
                            options={SLOT_MINUTES.map((id) => ({
                              id,
                              label: text('minutes', { count: formatNumber(Number(id), locale) }),
                            }))}
                          />
                          <AuthField
                            label={text('capacity')}
                            keyboardType="number-pad"
                            value={shown(rule.capacity)}
                            onChangeText={(value) => edit(rule.weekday, { capacity: toWhole(value) })}
                          />
                        </>
                      ) : (
                        <AuthField
                          label={text('maxSerials')}
                          keyboardType="number-pad"
                          value={shown(rule.maxSerials)}
                          onChangeText={(value) => edit(rule.weekday, { maxSerials: toWhole(value) })}
                        />
                      )}
                    </>
                  )}
                </Card>
              ))}

            {tab === 'holidays' && (
              <>
                <Card>
                  <AuthField
                    label={`${text('date')} (YYYY-MM-DD)`}
                    placeholder={toDhakaDate(Date.now())}
                    maxLength={10}
                    value={holidayDate}
                    onChangeText={setHolidayDate}
                  />
                  <AuthField label={text('reason')} maxLength={200} value={holidayNote} onChangeText={setHolidayNote} />
                  <Btn
                    disabled={saving || !holidayDate.trim()}
                    label={text('addHoliday')}
                    onPress={() => void addHoliday()}
                  />
                </Card>
                {exceptions.length === 0 && <EmptyCard title={text('noHolidays')} />}
                {exceptions.map((day) => (
                  <Card key={day.id ?? day.date}>
                    <Txt bold>{formatDate(day.date, locale)}</Txt>
                    <Txt size={13} tone="textSecondary">{day.note || text('noReason')}</Txt>
                    {!!day.id && (
                      <Btn
                        kind="secondary"
                        disabled={saving}
                        label={text('remove')}
                        onPress={() =>
                          void run(async (client) => void (await deleteAvailabilityException(client, day.id!)))
                        }
                      />
                    )}
                  </Card>
                ))}
              </>
            )}

            {/* Next to the button, because the list is long */}
            <Notice text={notice} />
            {tab === 'weekly' && (
              <Btn disabled={saving} label={text(saving ? 'saving' : 'save')} onPress={() => void saveWeek()} />
            )}
          </>
        )}
      </LoadGate>
    </Page>
  );
}
