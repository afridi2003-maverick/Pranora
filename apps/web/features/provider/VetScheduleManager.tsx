'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input } from '@pranora/ui';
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
import { LoadGate } from '../../components/LoadGate';
import { NoClinicNotice } from './NoClinicNotice';

// ─── Default Weekly Rules ───────────────────────────────────────────────────

const DEFAULT_RULES: ScheduleRule[] = [
  { weekday: 0, startTime: '09:00', endTime: '18:00', mode: 'slot', slotMinutes: 20, capacity: 1, maxSerials: null, locationId: 'loc-001', isActive: true },
  { weekday: 1, startTime: '09:00', endTime: '18:00', mode: 'slot', slotMinutes: 20, capacity: 1, maxSerials: null, locationId: 'loc-001', isActive: true },
  { weekday: 2, startTime: '09:00', endTime: '18:00', mode: 'slot', slotMinutes: 20, capacity: 1, maxSerials: null, locationId: 'loc-001', isActive: true },
  { weekday: 3, startTime: '09:00', endTime: '18:00', mode: 'slot', slotMinutes: 20, capacity: 1, maxSerials: null, locationId: 'loc-001', isActive: true },
  { weekday: 4, startTime: '09:00', endTime: '18:00', mode: 'serial', slotMinutes: 20, capacity: 1, maxSerials: 40, locationId: 'loc-001', isActive: true },
  { weekday: 5, startTime: '15:00', endTime: '20:00', mode: 'slot', slotMinutes: 30, capacity: 1, maxSerials: null, locationId: 'loc-001', isActive: false }, // Friday closed by default
  { weekday: 6, startTime: '10:00', endTime: '16:00', mode: 'serial', slotMinutes: 20, capacity: 1, maxSerials: 35, locationId: 'loc-001', isActive: true },
];

const DEFAULT_EXCEPTIONS: AvailabilityException[] = [
  { id: 'exc-1', locationId: 'loc-001', date: '2026-03-21', isClosed: true, note: 'Eid-ul-Fitr Holiday' },
  { id: 'exc-2', locationId: 'loc-001', date: '2026-03-22', isClosed: true, note: 'Eid-ul-Fitr Day 2' },
  { id: 'exc-3', locationId: 'loc-001', date: '2026-04-14', isClosed: true, note: 'Pohela Boishakh (Bengali New Year)' },
  { id: 'exc-4', locationId: 'loc-001', date: '2026-05-01', isClosed: true, note: 'May Day Holiday' },
];

const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_NAMES_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

interface ScheduleData {
  locationId: string | null;
  /** Set for a vet at someone else's clinic, who changes only their own hours. */
  vetId?: string | null;
  rules: ScheduleRule[];
  exceptions: AvailabilityException[];
}

export function VetScheduleManager() {
  const { locale } = useLocale();
  const isBangla = locale === 'bn';
  const { t: tr } = useLocale();
  const { supabase, user, isLive } = useSession();

  const [activeTab, setActiveTab] = useState<'weekly' | 'holidays'>('weekly');
  const [{ locationId, vetId, rules, exceptions }, setData, loadState] = useLiveData<ScheduleData>(
    async (client) => {
      const clinic = await getMyClinic(client);
      const employed = clinic ? null : await getDoctorWorkplace(client, user!.id);
      const locationId = clinic?.location.id ?? employed?.locationId;
      if (!locationId) return { locationId: null, rules: [], exceptions: [] };
      const vetId = employed?.vetId ?? null;
      const saved = await getVetSchedule(client, locationId, vetId);
      return {
        locationId,
        vetId,
        // A day without a saved rule is closed; the default hours are only a starting point.
        rules: DEFAULT_RULES.map((day) => {
          const found = saved.rules.find((r) => r.weekday === day.weekday);
          return found
            ? { ...found, isActive: true }
            : { ...day, locationId, isActive: false };
        }),
        exceptions: saved.exceptions,
      };
    },
    {
      empty: { locationId: null, rules: [], exceptions: [] },
      sample: { locationId: 'loc-001', rules: DEFAULT_RULES, exceptions: DEFAULT_EXCEPTIONS },
    }
  );
  const setRules = (update: (prev: ScheduleRule[]) => ScheduleRule[]) =>
    setData((prev) => ({ ...prev, rules: update(prev.rules) }));
  const setExceptions = (update: (prev: AvailabilityException[]) => AvailabilityException[]) =>
    setData((prev) => ({ ...prev, exceptions: update(prev.exceptions) }));
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New holiday input state
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayNote, setHolidayNote] = useState('');
  const [addingHoliday, setAddingHoliday] = useState(false);

  const t = {
    title: isBangla ? 'পশুচিকিৎসক সময়সূচী ও প্রাপ্যতা' : 'Vet Schedule & Availability',
    subtitle: isBangla
      ? 'সাপ্তাহিক কর্মঘণ্টা, পরামর্শ মোড (স্লট বনাম লাইভ সিরিয়াল কিউ) এবং ছুটির ব্যতিক্রম সেট করুন'
      : 'Configure weekly operating hours, consultation mode (slots vs live serials), and holiday exceptions',
    weeklyTab: isBangla ? 'সাপ্তাহিক সময়সূচী' : 'Weekly Schedule',
    holidaysTab: isBangla ? 'ছুটি ও ব্যতিক্রম দিনসমূহ' : 'Holidays & Exceptions',
    open: isBangla ? 'খোলা' : 'Open',
    closed: isBangla ? 'বন্ধ' : 'Closed',
    startTime: isBangla ? 'শুরুর সময়' : 'Start Time',
    endTime: isBangla ? 'শেষের সময়' : 'End Time',
    mode: isBangla ? 'মোড' : 'Mode',
    modeSlot: isBangla ? 'স্লট (Slot)' : 'Time Slots',
    modeSerial: isBangla ? 'সিরিয়াল (Serial)' : 'Serial Queue',
    slotMinutes: isBangla ? 'স্লট দৈর্ঘ্য' : 'Slot Duration',
    capacity: isBangla ? 'স্লট প্রতি রোগী' : 'Patients / Slot',
    maxSerials: isBangla ? 'সর্বোচ্চ সিরিয়াল' : 'Max Serials',
    saveSchedule: isBangla ? 'সময়সূচী সংরক্ষণ করুন' : 'Save Schedule',
    saving: isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving Schedule...',
    savedSuccess: isBangla ? 'সময়সূচী সফলভাবে সংরক্ষিত হয়েছে!' : 'Schedule configuration saved successfully!',
    addHoliday: isBangla ? 'ছুটি / ব্যতিক্রম যোগ করুন' : 'Add Holiday / Exception',
    holidayDate: isBangla ? 'তারিখ' : 'Date',
    holidayNote: isBangla ? 'কারণ / বিবরণ' : 'Reason / Note',
    holidayPlaceholder: isBangla ? 'যেমন: ঈদুল ফিতর, ক্লিনিক সংস্কার' : 'e.g. Eid-ul-Fitr, Renovation',
    delete: isBangla ? 'মুছুন' : 'Delete',
    noExceptions: isBangla ? 'কোনো নির্ধারিত ছুটি বা বন্ধের দিন নেই।' : 'No upcoming holidays or closed dates configured.',
    mins: isBangla ? 'মিনিট' : 'mins',
  };

  // ── Rule Updaters ──────────────────────────────────────────────────────────

  function updateRule(weekday: number, updates: Partial<ScheduleRule>) {
    setRules((prev) =>
      prev.map((r) => (r.weekday === weekday ? { ...r, ...updates } : r))
    );
  }

  // ── Save Weekly Schedule ───────────────────────────────────────────────────

  async function handleSaveSchedule() {
    if (!locationId) return;
    setErrorMsg(null);
    setSaveSuccess(false);
    const activeRules = rules.filter((r) => r.isActive);
    const invalidRule = activeRules.find((r) => r.startTime >= r.endTime);
    if (invalidRule) {
      setErrorMsg(
        isBangla
          ? 'খোলার সময় শেষের সময়ের চেয়ে আগে হতে হবে।'
          : 'Start time must be earlier than end time for all open days.'
      );
      return;
    }

    setSaving(true);
    try {
      if (isLive) {
        await saveScheduleRules(supabase, {
          locationId,
          vetId,
          rules: activeRules,
        });
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch {
      setErrorMsg(
        tr('common:load.actionFailed')
      );
    } finally {
      setSaving(false);
    }
  }

  // ── Add Holiday Exception ──────────────────────────────────────────────────

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!holidayDate || !locationId) return;

    setErrorMsg(null);
    setAddingHoliday(true);
    const newExc: AvailabilityException = {
      id: `exc-${Date.now()}`,
      locationId,
      date: holidayDate,
      isClosed: true,
      note: holidayNote || null,
    };

    try {
      if (isLive) {
        const res = await addAvailabilityException(supabase, {
          locationId,
          vetId,
          date: holidayDate,
          isClosed: true,
          note: holidayNote,
        });
        if (res?.id) newExc.id = res.id;
      }
      setExceptions((prev) =>
        [...prev.filter((x) => x.date !== holidayDate), newExc].sort((a, b) =>
          a.date.localeCompare(b.date)
        )
      );
      setHolidayDate('');
      setHolidayNote('');
    } catch {
      setErrorMsg(
        tr('common:load.actionFailed')
      );
    } finally {
      setAddingHoliday(false);
    }
  }

  // ── Delete Holiday Exception ───────────────────────────────────────────────

  async function handleDeleteException(id: string) {
    setErrorMsg(null);
    try {
      if (isLive) {
        await deleteAvailabilityException(supabase, id);
      }
      setExceptions((prev) => prev.filter((x) => x.id !== id));
    } catch {
      setErrorMsg(
        tr('common:load.actionFailed')
      );
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-content-primary">{t.title}</h1>
        <p className="text-sm text-content-secondary mt-1">{t.subtitle}</p>
      </div>

      {errorMsg && (
        <div className="p-4 bg-danger-soft border border-danger-line rounded-xl text-danger font-medium text-sm">
          {errorMsg}
        </div>
      )}

      {saveSuccess && (
        <div className="p-4 bg-app-tinted border border-stroke-medium rounded-xl text-accent font-medium text-sm flex items-center gap-2">
          <span>✓</span>
          <span>{t.savedSuccess}</span>
        </div>
      )}

      <LoadGate state={loadState}>
      {!locationId ? (
        <NoClinicNotice />
      ) : (
      <Card className="overflow-hidden">
        <div className="flex border-b border-stroke-subtle">
          <button
            onClick={() => setActiveTab('weekly')}
            className={`px-6 py-3.5 text-sm font-semibold transition-colors ${
              activeTab === 'weekly'
                ? 'border-b-2 border-stroke-active text-content-primary'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            {t.weeklyTab}
          </button>
          <button
            onClick={() => setActiveTab('holidays')}
            className={`px-6 py-3.5 text-sm font-semibold transition-colors flex items-center gap-2 ${
              activeTab === 'holidays'
                ? 'border-b-2 border-stroke-active text-content-primary'
                : 'text-content-secondary hover:text-content-primary'
            }`}
          >
            <span>{t.holidaysTab}</span>
            <span className="px-2 py-0.5 text-xs bg-app-elevated rounded-full font-bold">
              {exceptions.length}
            </span>
          </button>
        </div>

        <div className="p-6">
          {/* TAB 1: Weekly Schedule */}
          {activeTab === 'weekly' && (
            <div className="space-y-6">
              <div className="space-y-4">
                {rules.map((rule) => {
                  const dayName = isBangla ? DAY_NAMES_BN[rule.weekday] : DAY_NAMES_EN[rule.weekday];
                  const isOpen = rule.isActive ?? true;

                  return (
                    <div
                      key={rule.weekday}
                      className={`p-4 rounded-xl border transition-all ${
                        isOpen ? 'bg-app-card border-stroke-subtle' : 'bg-app-elevated border-stroke-subtle'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        {/* Day Name & Toggle */}
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <button
                            type="button"
                            onClick={() => updateRule(rule.weekday, { isActive: !isOpen })}
                            className={`px-3 py-1 text-xs font-bold rounded-full transition-colors ${
                              isOpen ? 'bg-green-600 text-white' : 'bg-app-elevated text-content-primary'
                            }`}
                          >
                            {isOpen ? t.open : t.closed}
                          </button>
                          <span className="font-semibold text-content-primary">{dayName}</span>
                        </div>

                        {/* Timing and Settings (shown if open) */}
                        {isOpen ? (
                          <div className="flex flex-wrap items-center gap-4 flex-1">
                            {/* Start Time */}
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-content-secondary">{t.startTime}:</span>
                              <input aria-label={isBangla ? 'শুরুর সময়' : 'Start time'}
                                type="time"
                                value={rule.startTime.slice(0, 5)}
                                onChange={(e) => updateRule(rule.weekday, { startTime: e.target.value })}
                                className="px-2.5 py-1 text-sm border rounded-lg font-mono focus:ring-1 focus:ring-stroke-focus"
                              />
                            </div>

                            {/* End Time */}
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-content-secondary">{t.endTime}:</span>
                              <input aria-label={isBangla ? 'শেষের সময়' : 'End time'}
                                type="time"
                                value={rule.endTime.slice(0, 5)}
                                onChange={(e) => updateRule(rule.weekday, { endTime: e.target.value })}
                                className="px-2.5 py-1 text-sm border rounded-lg font-mono focus:ring-1 focus:ring-stroke-focus"
                              />
                            </div>

                            {/* Mode Picker */}
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-content-secondary">{t.mode}:</span>
                              <select aria-label={isBangla ? 'বুকিংয়ের ধরন' : 'Booking type'}
                                value={rule.mode}
                                onChange={(e) =>
                                  updateRule(rule.weekday, {
                                    mode: e.target.value as 'slot' | 'serial',
                                    maxSerials: e.target.value === 'serial' ? 40 : null,
                                  })
                                }
                                className="px-2.5 py-1 text-sm border rounded-lg bg-app-card"
                              >
                                <option value="slot">{t.modeSlot}</option>
                                <option value="serial">{t.modeSerial}</option>
                              </select>
                            </div>

                            {/* Slot settings */}
                            {rule.mode === 'slot' && (
                              <div className="flex flex-wrap items-center gap-4">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-content-secondary">{t.slotMinutes}:</span>
                                  <select aria-label={isBangla ? 'প্রতি স্লটের সময়' : 'Slot length'}
                                    value={rule.slotMinutes}
                                    onChange={(e) => updateRule(rule.weekday, { slotMinutes: Number(e.target.value) })}
                                    className="px-2 py-1 text-sm border rounded-lg bg-app-card"
                                  >
                                    <option value={15}>15 {t.mins}</option>
                                    <option value={20}>20 {t.mins}</option>
                                    <option value={30}>30 {t.mins}</option>
                                    <option value={45}>45 {t.mins}</option>
                                    <option value={60}>60 {t.mins}</option>
                                  </select>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-content-secondary">{t.capacity}:</span>
                                  <input aria-label={isBangla ? 'প্রতি স্লটে রোগী' : 'Patients per slot'}
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={rule.capacity}
                                    onChange={(e) => updateRule(rule.weekday, { capacity: Number(e.target.value) })}
                                    className="w-16 px-2 py-1 text-sm border rounded-lg font-mono"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Serial settings */}
                            {rule.mode === 'serial' && (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-content-secondary">{t.maxSerials}:</span>
                                <input aria-label={isBangla ? 'সর্বোচ্চ সিরিয়াল' : 'Maximum serials'}
                                  type="number"
                                  min={10}
                                  max={200}
                                  step={5}
                                  value={rule.maxSerials ?? 40}
                                  onChange={(e) => updateRule(rule.weekday, { maxSerials: Number(e.target.value) })}
                                  className="w-20 px-2 py-1 text-sm border rounded-lg font-mono"
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-content-secondary italic">
                            {isBangla ? 'এই দিনে ক্লিনিক বন্ধ থাকবে' : 'Clinic is closed on this day'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Save Button */}
              <div className="flex justify-end pt-4 border-t border-stroke-subtle">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleSaveSchedule}
                  isLoading={saving}
                >
                  {saving ? t.saving : t.saveSchedule}
                </Button>
              </div>
            </div>
          )}

          {/* TAB 2: Holidays & Exceptions */}
          {activeTab === 'holidays' && (
            <div className="space-y-8">
              {/* Add Exception Form */}
              <form onSubmit={handleAddHoliday} className="p-4 bg-app-elevated rounded-xl border border-stroke-subtle space-y-4">
                <h3 className="text-sm font-bold text-content-primary">{t.addHoliday}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label={t.holidayDate}
                    type="date"
                    required
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                  />
                  <Input
                    label={t.holidayNote}
                    placeholder={t.holidayPlaceholder}
                    value={holidayNote}
                    onChange={(e) => setHolidayNote(e.target.value)}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={addingHoliday}
                  >
                    {t.addHoliday}
                  </Button>
                </div>
              </form>

              {/* Existing Exceptions List */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-content-primary uppercase tracking-wide">
                  {isBangla ? 'নির্ধারিত ছুটির দিনসমূহ' : 'Configured Holidays & Exceptions'}
                </h3>

                {exceptions.length === 0 ? (
                  <p className="text-center text-content-secondary py-10">{t.noExceptions}</p>
                ) : (
                  <div className="divide-y divide-stroke-subtle border border-stroke-subtle rounded-xl overflow-hidden bg-app-card">
                    {exceptions.map((exc) => (
                      <div
                        key={exc.id ?? exc.date}
                        className="flex items-center justify-between p-4 hover:bg-app-elevated"
                      >
                        <div className="flex items-center gap-4">
                          <Chip
                            variant="status"
                            label={t.closed}
                            statusType="emergency"
                          />
                          <div>
                            <div className="font-mono font-bold text-sm text-content-primary">
                              {exc.date}
                            </div>
                            <div className="text-xs text-content-secondary">
                              {exc.note || (isBangla ? 'বিশেষ ছুটি' : 'Special Day Off')}
                            </div>
                          </div>
                        </div>
                        {exc.id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteException(exc.id!)}
                          >
                            <span className="text-danger">{t.delete}</span>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>
      )}
      </LoadGate>
    </div>
  );
}
