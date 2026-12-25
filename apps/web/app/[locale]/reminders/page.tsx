'use client';

/**
 * HLT-2: Reminders Management Screen (Web)
 * Owner: afridi | apps/web/app/[locale]/reminders/page.tsx
 *
 * Shows upcoming pet reminders grouped by pet.
 * Supports: add reminder modal, mark-done, delete, repeat toggle.
 */

import React, { useState } from 'react';
import { formatDateTime, formatNumber, useLocale, type Locale } from '@pranora/i18n';
import {
  Bell,
  Bug,
  Button,
  Card,
  Check,
  ConfirmModal,
  Modal,
  PawPrint,
  Pill,
  Plus,
  Scissors,
  Smartphone,
  Stethoscope,
  Syringe,
  Trash2,
  type LucideIcon,
} from '@pranora/ui';
import {
  createReminder,
  deleteReminder,
  listMyPets,
  listReminders,
  markReminderDone,
  type CreateReminderParams,
  type ReminderItem,
  type ReminderType,
} from '@pranora/api';
import { useSession } from '../../../hooks/useSession';
import { useLiveData } from '../../../hooks/useLiveData';
import { LoadGate } from '../../../components/LoadGate';
import { EmptyState, IconTile, PageHeading } from '../../../components/dashboard';
import { NoPetsNotice } from '../../../components/NoPetsNotice';

// ── Mock Data ─────────────────────────────────────────────────────────────────

const MOCK_PETS = [
  { id: 'pet-1', name: 'Milo', species: 'dog' },
  { id: 'pet-2', name: 'Luna', species: 'cat' },
];

const INITIAL_REMINDERS: ReminderItem[] = [
  {
    id: 'rem-1',
    petId: 'pet-1',
    ownerId: 'user-1',
    type: 'vaccine',
    title: 'Rabies booster due',
    remindAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 2).toISOString(),
    repeatDays: 365,
    vaccinationId: null,
    isDone: false,
    lastSentAt: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'rem-2',
    petId: 'pet-2',
    ownerId: 'user-1',
    type: 'deworming',
    title: 'Monthly deworming',
    remindAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 5).toISOString(),
    repeatDays: 30,
    vaccinationId: null,
    isDone: false,
    lastSentAt: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'rem-3',
    petId: 'pet-1',
    ownerId: 'user-1',
    type: 'checkup',
    title: 'Annual wellness check',
    remindAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 10).toISOString(),
    repeatDays: null,
    vaccinationId: null,
    isDone: false,
    lastSentAt: null,
    createdAt: new Date().toISOString(),
  },
];

const REMINDER_TYPES: ReminderType[] = [
  'vaccine',
  'deworming',
  'flea_tick',
  'medicine',
  'grooming',
  'checkup',
  'custom',
];

const TYPE_ICONS: Record<ReminderType, LucideIcon> = {
  vaccine: Syringe,
  deworming: Bug,
  flea_tick: Bug,
  medicine: Pill,
  grooming: Scissors,
  checkup: Stethoscope,
  custom: Bell,
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function daysUntil(iso: string): number {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

// ── Add Reminder Modal ────────────────────────────────────────────────────────

interface AddReminderModalProps {
  pets: Array<{ id: string; name: string; species: string }>;
  onClose: () => void;
  onAdd: (params: CreateReminderParams) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function AddReminderModal({ pets, onClose, onAdd, t }: AddReminderModalProps) {
  const [petId, setPetId] = useState(pets[0]?.id ?? '');
  const [type, setType] = useState<ReminderType>('vaccine');
  const [title, setTitle] = useState('');
  const [remindAt, setRemindAt] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [repeatDays, setRepeatDays] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('health:reminders.form.title'));
      return;
    }
    if (!remindAt) {
      setError(t('health:reminders.form.remind_at'));
      return;
    }
    onAdd({
      petId,
      type,
      title: title.trim(),
      remindAt: new Date(remindAt).toISOString(),
      repeatDays: repeat && repeatDays ? parseInt(repeatDays, 10) : null,
    });
  }

  return (
    <Modal isOpen onClose={onClose} title={t('health:reminders.add_reminder')}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Pet selector */}
          <div>
            <label
              htmlFor="reminders-1"
              className="block text-sm font-medium text-content-secondary mb-1"
            >
              {t('health:reminders.form.pet')}
            </label>
            <select
              id="reminders-1"
              value={petId}
              onChange={(e) => setPetId(e.target.value)}
              className="w-full min-h-[48px] border border-stroke-subtle rounded-lg bg-app-card px-3 py-2 text-base text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            >
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Type */}
          <div>
            <label
              htmlFor="reminders-2"
              className="block text-sm font-medium text-content-secondary mb-1"
            >
              {t('health:reminders.form.type')}
            </label>
            <select
              id="reminders-2"
              value={type}
              onChange={(e) => setType(e.target.value as ReminderType)}
              className="w-full min-h-[48px] border border-stroke-subtle rounded-lg bg-app-card px-3 py-2 text-base text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            >
              {REMINDER_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {t(`health:reminders.types.${rt}`)}
                </option>
              ))}
            </select>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="reminders-3"
              className="block text-sm font-medium text-content-secondary mb-1"
            >
              {t('health:reminders.form.title')}
            </label>
            <input
              id="reminders-3"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('health:reminders.form.title_placeholder')}
              className="w-full min-h-[48px] border border-stroke-subtle rounded-lg bg-app-card px-3 py-2 text-base text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
          </div>

          {/* Date & Time */}
          <div>
            <label
              htmlFor="reminders-4"
              className="block text-sm font-medium text-content-secondary mb-1"
            >
              {t('health:reminders.form.remind_at')}
            </label>
            <input
              id="reminders-4"
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
              className="w-full min-h-[48px] border border-stroke-subtle rounded-lg bg-app-card px-3 py-2 text-base text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
            />
          </div>

          {/* Repeat toggle */}
          <div className="flex min-h-[48px] items-center gap-3">
            <input
              id="repeat-toggle"
              type="checkbox"
              checked={repeat}
              onChange={(e) => setRepeat(e.target.checked)}
              className="h-5 w-5 accent-green-600"
            />
            <label htmlFor="repeat-toggle" className="text-sm text-content-primary">
              {t('health:reminders.form.repeat_toggle')}
            </label>
          </div>

          {repeat && (
            <div>
              <label
                htmlFor="reminders-5"
                className="block text-sm font-medium text-content-secondary mb-1"
              >
                {t('health:reminders.form.repeat_days')}
              </label>
              <input
                id="reminders-5"
                type="number"
                min={1}
                max={365}
                value={repeatDays}
                onChange={(e) => setRepeatDays(e.target.value)}
                placeholder={t('health:reminders.form.repeat_placeholder')}
                className="w-full min-h-[48px] border border-stroke-subtle rounded-lg bg-app-card px-3 py-2 text-base text-content-primary focus:outline-none focus:ring-2 focus:ring-stroke-focus"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" variant="primary" className="flex-1">
              {t('health:reminders.add_reminder')}
            </Button>
          </div>
        </form>
    </Modal>
  );
}

// ── Reminder Card ─────────────────────────────────────────────────────────────

interface ReminderCardProps {
  reminder: ReminderItem;
  petName: string;
  locale: Locale;
  t: (key: string, params?: Record<string, string | number>) => string;
  onDone: (id: string) => void;
  onDelete: (id: string) => void;
}

function ReminderCard({ reminder, petName, locale, t, onDone, onDelete }: ReminderCardProps) {
  const days = daysUntil(reminder.remindAt);
  const urgent = days <= 1;
  const when =
    days === 0
      ? t('health:reminders.today')
      : days === 1
        ? t('health:reminders.tomorrow')
        : days > 1
          ? t('health:reminders.inDays', { days: formatNumber(days, locale) })
          : null;

  return (
    <Card
      className={`flex flex-col gap-4 sm:flex-row sm:items-center ${urgent ? '!border-warning-line' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <IconTile Icon={TYPE_ICONS[reminder.type]} tone={urgent ? 'warning' : 'default'} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-base font-semibold text-content-primary">
            {reminder.title}
          </p>
          <p
            className={`mt-0.5 text-sm ${urgent ? 'font-semibold text-warning' : 'text-content-secondary'}`}
          >
            {formatDateTime(reminder.remindAt, locale)}
            {when && ` — ${when}`}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-content-secondary">
            <span className="rounded-full bg-app-tinted px-2 py-0.5 font-semibold text-accent">
              {t(`health:reminders.types.${reminder.type}`)}
            </span>
            <span>{petName}</span>
            {(reminder.type === 'vaccine' || reminder.type === 'checkup') && (
              <span className="flex items-center gap-1">
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                {t('health:reminders.sms_badge')}
              </span>
            )}
            {reminder.repeatDays && (
              <span>
                {t('health:reminders.repeat', { days: formatNumber(reminder.repeatDays, locale) })}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
          onClick={() => onDone(reminder.id)}
        >
          {t('health:reminders.mark_done')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="!text-danger hover:!bg-danger-soft"
          leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          onClick={() => onDelete(reminder.id)}
        >
          {t('health:reminders.delete')}
        </Button>
      </div>
    </Card>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function RemindersPage() {
  const { t, locale } = useLocale();
  const { supabase, isLive, profile } = useSession();

  const [data, setData, loadState] = useLiveData(
    async (client) => {
      const [petsRes, reminders] = await Promise.all([listMyPets(client), listReminders(client)]);
      if (petsRes.error) throw new Error(petsRes.error);
      return {
        pets: petsRes.data.map((p) => ({ id: p.id, name: p.name, species: p.species as string })),
        reminders,
      };
    },
    {
      empty: { pets: [] as typeof MOCK_PETS, reminders: [] as ReminderItem[] },
      sample: { pets: MOCK_PETS, reminders: INITIAL_REMINDERS },
    }
  );
  const { pets, reminders } = data;
  const setReminders = (update: (prev: ReminderItem[]) => ReminderItem[]) =>
    setData((prev) => ({ ...prev, reminders: update(prev.reminders) }));
  const [showModal, setShowModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState('');

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function handleAdd(params: CreateReminderParams) {
    if (isLive) {
      try {
        const created = await createReminder(supabase, params);
        setReminders((prev) =>
          [...prev, created].sort(
            (a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime()
          )
        );
        setShowModal(false);
        showToast(t('health:reminders.success.created'));
      } catch {
        showToast(t('common:load.actionFailed'));
      }
      return;
    }

    const newReminder: ReminderItem = {
      id: `rem-${Date.now()}`,
      petId: params.petId,
      ownerId: 'user-1',
      type: params.type,
      title: params.title,
      remindAt: params.remindAt,
      repeatDays: params.repeatDays ?? null,
      vaccinationId: params.vaccinationId ?? null,
      isDone: false,
      lastSentAt: null,
      createdAt: new Date().toISOString(),
    };
    setReminders((prev) =>
      [...prev, newReminder].sort(
        (a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime()
      )
    );
    setShowModal(false);
    showToast(t('health:reminders.success.created'));
  }

  async function handleDone(id: string) {
    if (isLive) {
      try {
        await markReminderDone(supabase, id);
      } catch {
        showToast(t('common:load.actionFailed'));
        return;
      }
    }
    setReminders((prev) => prev.filter((r) => r.id !== id));
    showToast(t('health:reminders.success.done'));
  }

  function handleDelete(id: string) {
    setDeleteTargetId(id);
  }

  async function confirmDeleteReminder() {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      if (isLive) {
        try {
          await deleteReminder(supabase, deleteTargetId);
        } catch {
          showToast(t('common:load.actionFailed'));
          return;
        }
      }
      setReminders((prev) => prev.filter((r) => r.id !== deleteTargetId));
      showToast(t('health:reminders.success.deleted'));
      setDeleteTargetId(null);
    } finally {
      setIsDeleting(false);
    }
  }

  // Group by pet
  const byPet = pets
    .map((pet) => ({
      pet,
      items: reminders.filter((r) => r.petId === pet.id),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-green-600 text-white text-sm px-4 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {showModal && (
        <AddReminderModal
          pets={pets}
          onClose={() => setShowModal(false)}
          onAdd={handleAdd}
          t={t}
        />
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading
          title={t('health:reminders.title')}
          text={t('health:reminders.subtitle')}
        />
        {pets.length > 0 && (
          <Button
            variant="primary"
            leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
            onClick={() => setShowModal(true)}
          >
            {t('health:reminders.add_reminder')}
          </Button>
        )}
      </div>

      {/* SMS Reminder Active Notice Banner (HLT-6) */}
      {(!isLive || profile?.sms_opt_in) && (
        <div className="p-4 bg-app-tinted border border-stroke-medium rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <span className="text-sm font-medium text-accent">
              {t('health:reminders.sms_opt_in_notice')}
            </span>
          </div>
          <span className="shrink-0 text-sm font-semibold text-accent bg-app-tinted border border-stroke-medium px-2.5 py-0.5 rounded-full">
            {t('health:reminders.sms_active')}
          </span>
        </div>
      )}

      {/* Content */}
      <LoadGate state={loadState}>
        {pets.length === 0 ? (
          <NoPetsNotice />
        ) : reminders.length === 0 ? (
          <EmptyState
            title={t('health:reminders.empty')}
            text={t('health:reminders.empty_desc')}
            action={
              <Button onClick={() => setShowModal(true)}>{t('health:reminders.add_reminder')}</Button>
            }
          />
        ) : (
          <div className="space-y-8">
            {byPet.map(({ pet, items }) => (
              <section key={pet.id}>
                <h2 className="text-base font-semibold text-content-primary mb-3 flex items-center gap-2">
                  <PawPrint className="h-5 w-5 text-accent" aria-hidden="true" />
                  <span>{pet.name}</span>
                  <span className="text-sm font-normal text-content-secondary">
                    (
                    {items.length === 1
                      ? t('health:reminders.countOne')
                      : t('health:reminders.count', { count: formatNumber(items.length, locale) })}
                    )
                  </span>
                </h2>
                <div className="space-y-3">
                  {items.map((reminder) => (
                    <ReminderCard
                      key={reminder.id}
                      reminder={reminder}
                      petName={pet.name}
                      locale={locale}
                      t={t}
                      onDone={handleDone}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </LoadGate>

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteReminder}
        title={t('health:reminders.delete')}
        message={t('health:reminders.delete_confirm')}
        confirmLabel={t('health:reminders.delete')}
        cancelLabel={t('common:actions.cancel')}
        variant="danger"
        loading={isDeleting}
      />
    </>
  );
}
