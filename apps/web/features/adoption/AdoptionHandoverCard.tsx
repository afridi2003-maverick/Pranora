'use client';

import React, { useState } from 'react';
import { useLocale, formatDateTime } from '@pranora/i18n';
import { Card, Button, MapPin, PartyPopper, Calendar, CheckCircle2, Hourglass } from '@pranora/ui';
import type { HandoverDetails } from '@pranora/api';
import { DISTRICT_MAP } from '../../lib/districts';

interface AdoptionHandoverCardProps {
  initialDetails: HandoverDetails;
  currentUserId: string;
  onConfirmHandover?: (handoverId: string) => Promise<{ success: boolean; bothConfirmed?: boolean; error?: string }>;
  onBack?: () => void;
}

export function AdoptionHandoverCard({
  initialDetails,
  currentUserId,
  onConfirmHandover,
  onBack,
}: AdoptionHandoverCardProps) {
  const { t, isBangla, locale } = useLocale();
  const [details, setDetails] = useState<HandoverDetails>(initialDetails);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { handover, listing, giverName, adopterName } = details;
  const petName =
    details.petName ||
    (isBangla ? listing.title_bn || listing.title_en : listing.title_en || listing.title_bn) ||
    (isBangla ? 'প্রাণী' : 'Pet');

  const isGiver = handover.from_user_id === currentUserId;
  const isAdopter = handover.to_user_id === currentUserId;
  const isGiverConfirmed = Boolean(handover.giver_confirmed_at);
  const isAdopterConfirmed = Boolean(handover.adopter_confirmed_at);
  const isCompleted = Boolean(handover.completed_at) || (isGiverConfirmed && isAdopterConfirmed);

  const canConfirm =
    !isCompleted &&
    ((isGiver && !isGiverConfirmed) || (isAdopter && !isAdopterConfirmed));

  const district = DISTRICT_MAP[listing.district_id]
    ? isBangla
      ? DISTRICT_MAP[listing.district_id]?.bn
      : DISTRICT_MAP[listing.district_id]?.en
    : isBangla
    ? 'বাংলাদেশ'
    : 'Bangladesh';

  const photo = listing.photos?.[0] || '/images/no-pet-photo.svg';

  const handleConfirm = async () => {
    setIsConfirming(true);
    setErrorMessage(null);

    try {
      if (onConfirmHandover) {
        const res = await onConfirmHandover(handover.id);
        if (!res.success) {
          setErrorMessage(res.error || (isBangla ? 'হস্তান্তর নিশ্চিত করা সম্ভব হয়নি।' : 'Failed to confirm handover.'));
          return;
        }
      }

      const nowIso = new Date().toISOString();
      setDetails((prev) => {
        const nextGiver = isGiver ? nowIso : prev.handover.giver_confirmed_at;
        const nextAdopter = isAdopter ? nowIso : prev.handover.adopter_confirmed_at;
        const bothDone = Boolean(nextGiver && nextAdopter);

        return {
          ...prev,
          handover: {
            ...prev.handover,
            giver_confirmed_at: nextGiver,
            adopter_confirmed_at: nextAdopter,
            completed_at: bothDone ? nowIso : null,
          },
        };
      });
    } catch {
      setErrorMessage(isBangla ? 'সার্ভারে সমস্যা হয়েছে।' : 'Server error occurred.');
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* 1. Header Pet Card */}
      <Card className="p-5 bg-app-card border-stroke-subtle shadow-sm flex items-center gap-4">
        <img
          src={photo}
          alt={petName}
          className="w-20 h-20 rounded-xl object-cover border border-stroke-subtle flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full font-semibold uppercase bg-app-tinted text-accent">
              {t(`pets:species.${listing.species}`)}
            </span>
            <span className="text-xs text-content-secondary"><MapPin className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {district}</span>
          </div>
          <h2 className="text-lg font-bold text-content-primary truncate mt-1">
            {petName}
          </h2>
          <p className="text-xs text-content-secondary">
            {isBangla ? 'দুই-পক্ষীয় নিশ্চিতকরণ ও মালিকানা হস্তান্তর' : 'Two-Sided Handover & Transfer'}
          </p>
        </div>
      </Card>

      {/* 2. Completed State Banner */}
      {isCompleted && (
        <Card className="p-6 bg-app-tinted border border-stroke-medium text-accent space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl"><PartyPopper className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <div>
              <h3 className="font-extrabold text-base">
                {isBangla
                  ? 'হস্তান্তর সম্পন্ন! মালিকানা সফলভাবে স্থানান্তরিত হয়েছে'
                  : 'Handover Completed! Ownership Transferred'}
              </h3>
              <p className="text-xs opacity-90">
                {isBangla
                  ? 'উভয় পক্ষ নিশ্চিত করায় প্রাণীর প্রোফাইল ও মেডিকেল রেকর্ড নতুন গ্রহীতার নামে নিবন্ধিত হয়েছে।'
                  : 'Both parties confirmed. Pet profile and veterinary medical records transferred to the adopter.'}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-stroke-medium text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span><Calendar className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'কল্যাণ যাচাই সূচি: ৩০, ৯০ ও ১৮০ দিন' : 'Follow-up checks: 30, 90 & 180 days'}</span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = `/${locale}/adoption/followup/${handover.id}`;
                }}
              >
                {isBangla ? 'ফলো-আপ চেক-ইন' : 'View Follow-ups'}
              </Button>
              <span className="font-bold text-[11px] px-2.5 py-0.5 bg-app-card rounded-full">
                <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'একক হস্তান্তর সম্পন্ন' : 'One-Handover Policy'}
              </span>
            </div>
          </div>
        </Card>
      )}

      {/* 3. Two-Sided Confirmation Progress */}
      <Card className="p-6 bg-app-card border-stroke-subtle shadow-sm space-y-6">
        <div>
          <h3 className="text-base font-bold text-content-primary">
            {isBangla ? 'উভয় পক্ষের হস্তান্তর স্থিতি' : 'Two-Sided Handover Status'}
          </h3>
          <p className="text-xs text-content-secondary mt-0.5">
            {isBangla
              ? 'প্রাণীর সুরক্ষার্থে দাতা ও গ্রহীতা উভয়ের সম্মতি মিললে তবেই মালিকানা পরিবর্তন হয়।'
              : 'Ownership changes only when both the giver and the adopter confirm the handover.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Party A: Giver */}
          <div
            className={`p-4 rounded-xl border ${
              isGiverConfirmed
                ? 'bg-app-tinted border-stroke-medium'
                : 'bg-app-elevated border-stroke-subtle'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-content-secondary">
                {isBangla ? '১. দাতা (বর্তমান অভিভাবক)' : '1. Giver (Current Guardian)'}
              </span>
              <span className="text-lg">{isGiverConfirmed ? <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <Hourglass className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}</span>
            </div>
            <p className="font-bold text-sm text-content-primary">{giverName ?? '—'}</p>
            <p className="text-xs text-content-secondary mt-1">
              {isGiverConfirmed
                ? isBangla
                  ? `নিশ্চিত করেছেন: ${formatDateTime(handover.giver_confirmed_at!, locale)}`
                  : `Confirmed: ${formatDateTime(handover.giver_confirmed_at!, locale)}`
                : isBangla
                ? 'দাতার নিশ্চিতকরণের অপেক্ষায়'
                : 'Awaiting giver confirmation'}
            </p>
          </div>

          {/* Party B: Adopter */}
          <div
            className={`p-4 rounded-xl border ${
              isAdopterConfirmed
                ? 'bg-app-tinted border-stroke-medium'
                : 'bg-app-elevated border-stroke-subtle'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-content-secondary">
                {isBangla ? '২. গ্রহীতা (নতুন দত্তককারী)' : '2. Adopter (New Guardian)'}
              </span>
              <span className="text-lg">{isAdopterConfirmed ? <CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> : <Hourglass className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" />}</span>
            </div>
            <p className="font-bold text-sm text-content-primary">{adopterName ?? '—'}</p>
            <p className="text-xs text-content-secondary mt-1">
              {isAdopterConfirmed
                ? isBangla
                  ? `নিশ্চিত করেছেন: ${formatDateTime(handover.adopter_confirmed_at!, locale)}`
                  : `Confirmed: ${formatDateTime(handover.adopter_confirmed_at!, locale)}`
                : isBangla
                ? 'গ্রহীতার নিশ্চিতকরণের অপেক্ষায়'
                : 'Awaiting adopter confirmation'}
            </p>
          </div>
        </div>

        {/* Action Button */}
        {canConfirm && (
          <div className="p-4 bg-warning-soft rounded-xl border border-warning-line space-y-3">
            <p className="text-xs text-warning font-medium">
              {isGiver
                ? isBangla
                  ? 'আপনি কি প্রাণীটিকে সফলভাবে নতুন দত্তককারীর কাছে হস্তান্তর করেছেন?'
                  : 'Have you safely handed over the pet to the approved adopter?'
                : isBangla
                ? 'আপনি কি প্রাণীটিকে সুস্থ অবস্থায় ব্যক্তিগতভাবে বুঝে পেয়েছেন?'
                : 'Have you received the pet in good condition?'}
            </p>

            <Button
              variant="primary"
              className="w-full py-2.5"
              onClick={handleConfirm}
              disabled={isConfirming}
            >
              {isConfirming
                ? isBangla ? 'নিশ্চিত করা হচ্ছে...' : 'Confirming...'
                : isBangla ? 'হস্তান্তর নিশ্চিত করুন' : 'Confirm Handover'}
            </Button>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-danger-soft text-danger rounded-lg text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Back navigation */}
        {onBack && (
          <div className="pt-2 border-t border-stroke-subtle flex justify-end">
            <Button variant="ghost" size="sm" onClick={onBack}>
              {isBangla ? 'ফিরে যান' : 'Back'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
