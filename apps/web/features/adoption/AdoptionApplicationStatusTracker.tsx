'use client';

import React, { useState } from 'react';
import { formatDate, formatNumber, useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Check,
  ChevronDown,
  ConfirmModal,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  X,
} from '@pranora/ui';
import { EmptyState } from '../../components/dashboard';
import type { AdoptionApplicationWithListing } from '@pranora/api';
import type { AdoptionApplicationStatus } from '@pranora/types';
import { DISTRICT_MAP } from '../../lib/districts';

interface AdoptionApplicationStatusTrackerProps {
  initialApplications: AdoptionApplicationWithListing[];
  onWithdrawApplication?: (applicationId: string) => Promise<{ success: boolean; error?: string }>;
  onViewListing?: (listingId: string) => void;
  onGoToHandover?: (listingId: string) => void;
}

const STATUS_STEPS: {
  key: 'submitted' | 'under_review' | 'decision';
  bn: string;
  en: string;
}[] = [
  { key: 'submitted', bn: 'জমা হয়েছে', en: 'Submitted' },
  { key: 'under_review', bn: 'দেখা হচ্ছে', en: 'Under Review' },
  { key: 'decision', bn: 'চূড়ান্ত সিদ্ধান্ত', en: 'Decision' },
];

export function AdoptionApplicationStatusTracker({
  initialApplications,
  onWithdrawApplication,
  onViewListing,
  onGoToHandover,
}: AdoptionApplicationStatusTrackerProps) {
  const { t, isBangla, locale } = useLocale();
  const [applications, setApplications] = useState<AdoptionApplicationWithListing[]>(initialApplications);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [askedId, setAskedId] = useState<string | null>(null);
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);

  const handleWithdraw = async (applicationId: string) => {
    setWithdrawingId(applicationId);
    setErrorId(null);
    try {
      if (onWithdrawApplication) {
        const result = await onWithdrawApplication(applicationId);
        if (!result.success) {
          setErrorId(applicationId);
          return;
        }
      }
      setApplications((prev) =>
        prev.map((item) =>
          item.application.id === applicationId
            ? {
                ...item,
                application: {
                  ...item.application,
                  status: 'withdrawn' as AdoptionApplicationStatus,
                },
              }
            : item
        )
      );
    } finally {
      setWithdrawingId(null);
      setAskedId(null);
    }
  };

  const getStepState = (
    currentStatus: AdoptionApplicationStatus,
    stepKey: 'submitted' | 'under_review' | 'decision'
  ): 'completed' | 'current' | 'upcoming' | 'rejected' => {
    if (currentStatus === 'rejected') {
      if (stepKey === 'decision') return 'rejected';
      return 'completed';
    }

    if (currentStatus === 'withdrawn') {
      return 'upcoming';
    }

    if (stepKey === 'submitted') {
      return currentStatus === 'submitted' ? 'current' : 'completed';
    }

    if (stepKey === 'under_review') {
      if (currentStatus === 'submitted') return 'upcoming';
      if (currentStatus === 'under_review') return 'current';
      return 'completed';
    }

    if (stepKey === 'decision') {
      return currentStatus === 'approved' ? 'completed' : 'upcoming';
    }

    return 'upcoming';
  };

  if (applications.length === 0) {
    return (
      <EmptyState
        title={isBangla ? 'এখনো কোনো দত্তক আবেদন জমা দেননি' : 'No adoption applications yet'}
        text={
          isBangla
            ? 'দত্তকের তালিকা দেখে আপনার পছন্দের প্রাণীর জন্য আবেদন করতে পারেন।'
            : 'Browse the public adoption portal to find and apply for rescued pets.'
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {applications.map(({ application, listing }) => {
        const isApproved = application.status === 'approved';
        const isRejected = application.status === 'rejected';
        const isWithdrawn = application.status === 'withdrawn';
        const isUnderReview = application.status === 'under_review';
        const isPendingDecision = !isApproved && !isRejected && !isWithdrawn;
        const isExpanded = expandedAppId === application.id;

        const title = isBangla
          ? listing.title_bn || listing.title_en || 'প্রাণী'
          : listing.title_en || listing.title_bn || 'Pet';

        const district = DISTRICT_MAP[listing.district_id]
          ? isBangla
            ? DISTRICT_MAP[listing.district_id]?.bn
            : DISTRICT_MAP[listing.district_id]?.en
          : isBangla
          ? 'বাংলাদেশ'
          : 'Bangladesh';

        const photo = listing.photos?.[0] || '/images/no-pet-photo.svg';

        return (
          <Card
            key={application.id}
            className="space-y-4"
          >
            {/* Header: Pet Summary & Status Chip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stroke-subtle">
              <div className="flex items-center gap-3">
                <img
                  src={photo}
                  alt={title}
                  className="w-14 h-14 rounded-xl object-cover border border-stroke-subtle flex-shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold px-2 py-0.5 rounded bg-app-elevated text-content-primary">
                      {t(`pets:species.${listing.species}`)}
                    </span>
                    <span className="flex items-center gap-1 text-sm text-content-secondary">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      {district}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-content-primary mt-0.5">
                    {title}
                  </h2>
                  <p className="text-sm text-content-secondary">
                    {isBangla ? 'আবেদনের তারিখ: ' : 'Applied on: '}
                    {formatDate(application.created_at, locale)}
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <div className="self-start sm:self-center">
                <span
                  className={`px-3 py-1 rounded-full text-sm font-bold tracking-wide ${
                    isApproved
                      ? 'bg-app-tinted text-accent border border-stroke-medium'
                      : isRejected
                      ? 'bg-danger-soft text-danger border border-danger-line'
                      : isWithdrawn
                      ? 'bg-app-elevated text-content-primary'
                      : isUnderReview
                      ? 'bg-app-elevated text-content-primary border border-stroke-medium'
                      : 'bg-warning-soft text-warning border border-warning-line'
                  }`}
                >
                  {isApproved
                    ? isBangla ? 'অনুমোদিত' : 'Approved'
                    : isRejected
                    ? isBangla ? 'বাতিল' : 'Rejected'
                    : isWithdrawn
                    ? isBangla ? 'প্রত্যাহারকৃত' : 'Withdrawn'
                    : isUnderReview
                    ? isBangla ? 'দেখা হচ্ছে' : 'Under Review'
                    : isBangla ? 'জমা হয়েছে' : 'Submitted'}
                </span>
              </div>
            </div>

            {/* 3-Step Lifecycle Timeline */}
            <div className="py-2">
              <div className="flex items-center justify-between relative">
                {STATUS_STEPS.map((step, idx) => {
                  const state = getStepState(application.status, step.key);
                  const isLast = idx === STATUS_STEPS.length - 1;

                  return (
                    <React.Fragment key={step.key}>
                      <div className="flex flex-col items-center flex-1 z-10">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                            state === 'completed'
                              ? 'bg-green-600 text-white'
                              : state === 'current'
                              ? 'bg-app-tinted text-accent ring-4 ring-stroke-focus'
                              : state === 'rejected'
                              ? 'bg-emergency-600 text-white'
                              : 'bg-app-elevated text-content-secondary'
                          }`}
                        >
                          {state === 'completed' ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : state === 'rejected' ? (
                            <X className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            formatNumber(idx + 1, locale)
                          )}
                        </div>
                        <span className="text-sm font-semibold text-content-primary mt-1.5 text-center">
                          {isLast && isApproved
                            ? isBangla ? 'অনুমোদিত' : 'Approved'
                            : isLast && isRejected
                            ? isBangla ? 'বাতিল' : 'Rejected'
                            : isBangla ? step.bn : step.en}
                        </span>
                      </div>

                      {!isLast && (
                        <div
                          className={`flex-1 h-0.5 -mx-2 -mt-4 transition-all ${
                            state === 'completed'
                              ? 'bg-green-500'
                              : 'bg-app-elevated'
                          }`}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Celebration Card when Approved */}
            {isApproved && (
              <div className="p-3.5 bg-app-tinted rounded-xl border border-stroke-medium text-accent space-y-1.5">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h2 className="font-bold text-sm">
                    {isBangla ? 'অভিনন্দন! আপনার আবেদন অনুমোদিত হয়েছে' : 'Congratulations! Application Approved'}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed">
                  {isBangla
                    ? 'আশ্রয়কেন্দ্র বা লিস্টার আপনার আবেদনটি মঞ্জুর করেছেন। পরবর্তী ধাপ হিসেবে দুই-পক্ষীয় সুরক্ষিত হস্তান্তরের মাধ্যমে প্রাণীর চূড়ান্ত মালিকানা ও স্বাস্থ্য রেকর্ড নামে স্থানান্তর করা হবে।'
                    : 'The caretaker has approved your application! Next, proceed to the two-sided handover finalize ownership transfer.'}
                </p>
                {application.decision_note && (
                  <p className="text-sm bg-app-card p-2 rounded border border-stroke-medium text-accent">
                    <span className="font-semibold">{isBangla ? 'লিস্টারের বার্তা: ' : 'Guardian Note: '}</span>
                    {application.decision_note}
                  </p>
                )}

                <div className="pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      if (onGoToHandover) {
                        onGoToHandover(application.listing_id);
                      } else {
                        window.location.href = `/${locale}/adoption/handover/${application.listing_id}`;
                      }
                    }}
                  >
                    {isBangla ? 'হস্তান্তর প্রক্রিয়া ও নিশ্চিতকরণ' : 'View Handover Details'}
                  </Button>
                </div>
              </div>
            )}

            {/* Rejection Note */}
            {isRejected && application.decision_note && (
              <div className="p-3 bg-danger-soft rounded-xl border border-danger-line text-danger space-y-1">
                <h2 className="font-bold text-sm">
                  {isBangla ? 'পর্যালোচকের সিদ্ধান্ত ও কারণ:' : 'Reviewer Decision & Note:'}
                </h2>
                <p className="text-sm whitespace-pre-line">
                  {application.decision_note}
                </p>
              </div>
            )}

            {/* Application Details Toggle */}
            <div>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setExpandedAppId(isExpanded ? null : application.id)}
                className="flex min-h-[48px] items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isExpanded
                    ? isBangla ? 'জমা দেওয়া তথ্য সংক্ষেপ করুন' : 'Hide submitted details'
                    : isBangla ? 'জমা দেওয়া তথ্য দেখুন' : 'View submitted details'}
                </span>
              </button>

              {isExpanded && (
                <div className="mt-2.5 p-3 rounded-lg bg-app-elevated border border-stroke-subtle text-sm space-y-2">
                  <p>
                    <span className="font-semibold">{isBangla ? 'বাসার ধরন: ' : 'Home Type: '}</span>
                    {t(`adoption:application.homeType.${application.home_type}`)}
                  </p>
                  <p>
                    <span className="font-semibold">{isBangla ? 'অন্যান্য পোষা প্রাণী: ' : 'Other Pets: '}</span>
                    {application.has_other_pets ? (isBangla ? 'হ্যাঁ' : 'Yes') : (isBangla ? 'না' : 'No')}
                  </p>
                  {application.experience && (
                    <p>
                      <span className="font-semibold">{isBangla ? 'পূর্ব অভিজ্ঞতা: ' : 'Experience: '}</span>
                      {application.experience}
                    </p>
                  )}
                  <p>
                    <span className="font-semibold">{isBangla ? 'দত্তক নেওয়ার কারণ: ' : 'Reason: '}</span>
                    {application.reason}
                  </p>
                </div>
              )}
            </div>

            {errorId === application.id && (
              <p role="alert" className="text-sm text-danger">
                {t('common:load.actionFailed')}
              </p>
            )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stroke-subtle">
              <span className="flex items-center gap-1.5 text-sm text-content-secondary">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                {isBangla ? '১০০% মানবিক সিদ্ধান্ত' : '100% Human Decision'}
              </span>

              <div className="flex items-center gap-2">
                {onViewListing && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onViewListing(listing.id)}
                  >
                    {isBangla ? 'তালিকা দেখুন' : 'View Listing'}
                  </Button>
                )}

                {isPendingDecision && onWithdrawApplication && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setAskedId(application.id)}
                    disabled={withdrawingId === application.id}
                  >
                    {withdrawingId === application.id
                      ? isBangla ? 'প্রত্যাহার হচ্ছে...' : 'Withdrawing...'
                      : isBangla ? 'আবেদন প্রত্যাহার' : 'Withdraw'}
                  </Button>
                )}
              </div>
            </div>
          </Card>
        );
      })}

      <ConfirmModal
        isOpen={askedId !== null}
        onClose={() => setAskedId(null)}
        onConfirm={() => askedId && handleWithdraw(askedId)}
        title={t('adoption:application.withdrawTitle')}
        message={t('adoption:application.withdrawText')}
        confirmLabel={t('adoption:application.withdraw')}
        cancelLabel={t('common:actions.cancel')}
        loading={withdrawingId !== null}
      />
    </div>
  );
}
