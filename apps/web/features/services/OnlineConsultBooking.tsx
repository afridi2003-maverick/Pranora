'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input } from '@pranora/ui';
import {
  listOnlineConsultVets,
  createOnlineConsultation,
  getMyOnlineConsultations,
  type OnlineVetOption,
  type OnlineConsultation,
  type OnlineConsultMode,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useNow } from '../../hooks/useNow';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { LoadGate } from '../../components/LoadGate';
import { NoPetsNotice } from '../../components/NoPetsNotice';
import { PetPicker } from '../pets/PetPicker';
import { ConsultCard } from './ConsultCard';
import { DEMO_PETS } from './demoPets';

/** A time for the date field, in Bangladesh time (UTC+6 all year). */
const toField = (ms: number) => new Date(ms + 6 * 3_600_000).toISOString().slice(0, 16);

export function OnlineConsultBooking() {
  const { t, locale } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets(DEMO_PETS);
  const isBangla = locale === 'bn';

  const [vets, , vetsState] = useLiveData<OnlineVetOption[]>(listOnlineConsultVets, {
    empty: [],
    sample: () => listOnlineConsultVets(null),
    requireAuth: false,
  });
  const [selectedVetId, setSelectedVetId] = useState<string>('');
  const [callMode, setCallMode] = useState<OnlineConsultMode>('video');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [consultations, setConsultations, historyState] = useLiveData<OnlineConsultation[]>(
    getMyOnlineConsultations,
    { empty: [], sample: () => getMyOnlineConsultations(null) }
  );
  const payment = useOnlinePayment();
  const now = useNow();
  const [when, setWhen] = useState('');
  // The page is built ahead of time, so the clock is read only in the browser
  useEffect(() => setWhen(toField(Date.now() + 30 * 60_000)), []);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCreated, setLastCreated] = useState<OnlineConsultation | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedVet = vets.find((v) => v.vetId === selectedVetId) ?? vets[0];

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVet) return;
    if (needsSignIn) {
      setErrorMsg(t('common:signInNotice.message'));
      return;
    }
    if (!selectedPet) {
      setErrorMsg(t('pets:needPet.message'));
      return;
    }
    if (chiefComplaint.trim().length < 5) {
      setErrorMsg(
        isBangla
          ? 'অনুগ্রহ করে পোষ্যের লক্ষণ অন্তত ৫ অক্ষরে লিখুন।'
          : 'Please describe the pet symptoms (at least 5 characters).'
      );
      return;
    }
    const scheduledAt = new Date(`${when}:00+06:00`);
    if (!(scheduledAt.getTime() > Date.now())) {
      setErrorMsg(t('booking:consult.badTime'));
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await createOnlineConsultation(
        isLive ? supabase : null,
        {
          vetId: selectedVet.vetId,
          petId: selectedPet.id,
          callMode,
          chiefComplaint: chiefComplaint.trim(),
          scheduledAt: scheduledAt.toISOString(),
          feeBdt: selectedVet.feeBdt,
        },
        {
          vetName: isBangla ? selectedVet.nameBn : selectedVet.nameEn,
          petName: selectedPet.name,
        }
      );
      setLastCreated(created);
      setConsultations((prev) => [created, ...prev]);
      setChiefComplaint('');
    } catch {
      setErrorMsg(
        t('common:load.actionFailed')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const markCancelled = (id: string) => {
    const change = (c: OnlineConsultation): OnlineConsultation =>
      c.id === id ? { ...c, status: 'cancelled' } : c;
    setConsultations((prev) => prev.map(change));
    setLastCreated((prev) => prev && change(prev));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'অনলাইন ভেট পরামর্শ' : 'Online Vet Consultation'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla
            ? 'যাচাইকৃত পশু চিকিৎসকের সাথে অডিও বা ভিডিও পরামর্শ বুক করুন'
            : 'Book a paid audio or video consultation with a verified vet'}
        </p>
      </div>

      {errorMsg && (
        <Card className="p-3 border-danger-line bg-danger-soft">
          <p className="text-sm text-danger">{errorMsg}</p>
        </Card>
      )}

      {lastCreated && (
        <section role="status" aria-label={t('booking:consult.callName')}>
          <ConsultCard consult={lastCreated} payment={payment} now={now} onCancelled={markCancelled} />
        </section>
      )}

      <form onSubmit={handleBook} className="space-y-5">
        <Card className="p-5 space-y-4">
          <h2 className="text-base font-semibold text-content-primary">
            {isBangla ? 'অনলাইন পশু চিকিৎসক বেছে নিন' : 'Choose an Online Vet'}
          </h2>
          <LoadGate state={vetsState}>
          {vets.length === 0 && <p className="text-sm text-content-secondary">{t('booking:consult.noVets')}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {vets.map((vet) => {
              const selected = vet.vetId === selectedVetId;
              return (
                <button
                  type="button"
                  key={vet.vetId}
                  onClick={() => setSelectedVetId(vet.vetId)}
                  className={`text-left p-4 rounded-xl border transition ${
                    selected
                      ? 'border-stroke-active bg-app-tinted'
                      : 'border-stroke-subtle'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm text-content-primary">
                      {isBangla ? vet.nameBn : vet.nameEn}
                    </p>
                    <Chip
                      variant="status"
                      statusType={vet.availableNow ? 'confirmed' : 'neutral'}
                      label={
                        vet.availableNow
                          ? isBangla
                            ? 'অনলাইন'
                            : 'Online'
                          : isBangla
                            ? 'শিডিউল'
                            : 'Scheduled'
                      }
                    />
                  </div>
                  <p className="text-xs text-content-secondary mt-1">
                    {isBangla ? vet.specialtyBn : vet.specialtyEn}
                  </p>
                  <p className="text-sm font-bold text-accent mt-2">
                    ৳{formatNumber(vet.feeBdt, locale)}
                  </p>
                </button>
              );
            })}
          </div>
          </LoadGate>
        </Card>

        <Card className="p-5 space-y-4">
          <LoadGate state={petsState}>
            {pets.length === 0 ? (
              <NoPetsNotice />
            ) : (
              <PetPicker
                pets={pets}
                selectedPetId={selectedPet?.id ?? null}
                onSelectPet={setSelectedPet}
              />
            )}
          </LoadGate>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-content-primary">
              {isBangla ? 'পরামর্শের মাধ্যম' : 'Consultation Mode'}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={callMode === 'video' ? 'primary' : 'ghost'}
                onClick={() => setCallMode('video')}
              >
                {isBangla ? 'ভিডিও কল' : 'Video Call'}
              </Button>
              <Button
                type="button"
                variant={callMode === 'audio' ? 'primary' : 'ghost'}
                onClick={() => setCallMode('audio')}
              >
                {isBangla ? 'অডিও কল' : 'Audio Call'}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="consult-complaint" className="block text-sm font-semibold text-content-primary">
              {isBangla ? 'পোষ্যের লক্ষণ / মূল সমস্যা' : 'Pet Symptoms / Chief Complaint'}
            </label>
            <textarea
              id="consult-complaint"
              rows={3}
              required
              minLength={5}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder={
                isBangla
                  ? 'লক্ষণ, কতদিন ধরে হচ্ছে এবং সাম্প্রতিক পরিবর্তন লিখুন...'
                  : 'Describe symptoms, duration, and any recent changes...'
              }
              className="w-full rounded-lg border border-stroke-medium bg-app-bg px-3 py-2 text-sm text-content-primary"
            />
          </div>

          <Input
            type="datetime-local"
            label={t('booking:consult.when')}
            helperText={t('booking:consult.whenHint')}
            required
            min={when ? toField(now) : undefined}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />

          <div className="flex items-center justify-between pt-2">
            <p className="text-sm font-semibold text-content-primary">
              {isBangla ? 'পরামর্শ ফি:' : 'Consultation Fee:'}{' '}
              <span className="text-accent">
                {selectedVet ? `৳${formatNumber(selectedVet.feeBdt, locale)}` : '—'}
              </span>
            </p>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || chiefComplaint.trim().length < 5}
            >
              {isSubmitting
                ? isBangla
                  ? 'প্রক্রিয়াকরণ...'
                  : 'Processing...'
                : isBangla
                  ? 'পরামর্শের অনুরোধ করুন'
                  : 'Request Consultation'}
            </Button>
          </div>
        </Card>
      </form>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-content-primary">
            {isBangla ? 'আমার অনলাইন পরামর্শসমূহ' : 'My Online Consultations'}
          </h2>
          <Link
            href={`/${locale}/calls/history`}
            className="inline-flex min-h-[48px] items-center font-medium text-accent hover:underline"
          >
            {t('booking:consult.history')}
          </Link>
        </div>
        {historyState.status === 'error' && (
          <p className="text-sm text-danger">{t('common:load.failed')}</p>
        )}
        {historyState.status === 'ready' && consultations.length === 0 && (
          <p className="text-sm text-content-secondary">{t('booking:consult.empty')}</p>
        )}
        {consultations
          .filter((c) => c.id !== lastCreated?.id)
          .map((c) => (
            <ConsultCard key={c.id} consult={c} payment={payment} now={now} onCancelled={markCancelled} />
          ))}
      </div>
    </div>
  );
}
