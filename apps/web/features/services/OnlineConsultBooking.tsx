'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  listOnlineConsultVets,
  createOnlineConsultation,
  getMyOnlineConsultations,
  getOnlineSlots,
  needsConsultAdvance,
  type OnlineSlot,
  type OnlineVetOption,
  type OnlineConsultation,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { useLiveData } from '../../hooks/useLiveData';
import { useMyPets } from '../../hooks/useMyPets';
import { useNow } from '../../hooks/useNow';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { LoadGate } from '../../components/LoadGate';
import { NoPetsNotice } from '../../components/NoPetsNotice';
import { PetPicker } from '../pets/PetPicker';
import { addDemoConsult, demoOnlineSlots, demoWork } from '../../lib/demoWork';
import { ConsultCard } from './ConsultCard';
import { ConsultTimePicker } from './ConsultTimePicker';
import { DEMO_PETS } from './demoPets';

export function OnlineConsultBooking() {
  const { t, locale } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const { pets, petsState, selectedPet, setSelectedPet } = useMyPets(DEMO_PETS);
  const isBangla = locale === 'bn';

  const [vets, , vetsState] = useLiveData<OnlineVetOption[]>(listOnlineConsultVets, {
    empty: [],
    // The demo doctor is the first one, so the two demos show the same schedule and requests
    sample: async () => {
      const { vetProfile } = demoWork();
      const [first, ...others] = await listOnlineConsultVets(null);
      return [
        {
          ...first!,
          nameEn: vetProfile.nameEn ?? first!.nameEn,
          nameBn: vetProfile.nameBn ?? first!.nameBn,
          feeBdt: vetProfile.consultationFee ?? first!.feeBdt,
        },
        ...others,
      ];
    },
    requireAuth: false,
  });
  const [selectedVetId, setSelectedVetId] = useState<string>('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [consultations, setConsultations, historyState] = useLiveData<OnlineConsultation[]>(
    getMyOnlineConsultations,
    { empty: [], sample: () => getMyOnlineConsultations(null) }
  );
  const payment = useOnlinePayment();
  const now = useNow();
  const [when, setWhen] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCreated, setLastCreated] = useState<OnlineConsultation | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedVet = vets.find((v) => v.vetId === selectedVetId) ?? vets[0];
  // Only the times the vet has opened for online visits
  const [slots, , slotsState] = useLiveData<OnlineSlot[]>(
    async (client) => (selectedVet ? getOnlineSlots(client, selectedVet.vetId) : []),
    {
      empty: [],
      sample: () => demoOnlineSlots(),
      deps: [selectedVet?.vetId],
      requireAuth: false,
    }
  );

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
    if (!when || !(Date.parse(when) > Date.now())) {
      setErrorMsg(t('booking:consult.chooseTime'));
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
          callMode: 'video',
          chiefComplaint: chiefComplaint.trim(),
          scheduledAt: when,
          feeBdt: selectedVet.feeBdt,
        },
        {
          vetName: isBangla ? selectedVet.nameBn : selectedVet.nameEn,
          petName: selectedPet.name,
        }
      );
      if (!isLive) {
        created.status = 'pending_payment';
        created.paymentStatus = 'paid';
        addDemoConsult({
          id: created.id,
          petId: selectedPet.id,
          petName: selectedPet.name,
          species: selectedPet.species,
          ownerName: isBangla ? 'ডেমো ব্যবহারকারী' : 'Demo user',
          ownerPhone: '+8801700000000',
          callMode: 'video',
          complaint: created.chiefComplaint,
          scheduledAt: when,
          feeBdt: created.feeBdt,
          paymentStatus: 'paid',
          status: 'pending_payment',
        });
      }
      setLastCreated(created);
      setConsultations((prev) => [created, ...prev]);
      setChiefComplaint('');
      // The vet sees the request once this is paid. The card keeps a button for a second try.
      if (needsConsultAdvance(created)) {
        await payment
          .pay({ consultationId: created.id }, 'card')
          .catch(() => setErrorMsg(t('booking:consult.savedPayFailed')));
      }
    } catch (err) {
      const isTaken = err instanceof Error && err.message.includes('consult_time_unavailable');
      setErrorMsg(t(isTaken ? 'booking:errors.slotTaken' : 'common:load.actionFailed'));
    } finally {
      // The chosen time is taken now, by this request or by someone else's
      setWhen(null);
      slotsState.reload();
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
              const selected = vet.vetId === selectedVet?.vetId;
              return (
                <button
                  type="button"
                  key={vet.vetId}
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedVetId(vet.vetId);
                    setWhen(null);
                  }}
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

          <LoadGate state={slotsState}>
            <ConsultTimePicker slots={slots} now={now} value={when} onChange={setWhen} />
          </LoadGate>

          <p className="text-sm text-content-secondary">
            {t(`booking:consult.${payment.isOff ? 'payOff' : isLive ? 'advanceHint' : 'advanceDemo'}`)}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-sm font-semibold text-content-primary">
              {isBangla ? 'পরামর্শ ফি:' : 'Consultation Fee:'}{' '}
              <span className="text-accent">
                {selectedVet ? `৳${formatNumber(selectedVet.feeBdt, locale)}` : '—'}
              </span>
            </p>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || payment.isOff || !when || chiefComplaint.trim().length < 5}
            >
              {isSubmitting
                ? isBangla
                  ? 'প্রক্রিয়াকরণ...'
                  : 'Processing...'
                : t('booking:consult.payAndRequest', {
                    amount: formatCurrency(selectedVet?.feeBdt ?? 0, locale),
                  })}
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
