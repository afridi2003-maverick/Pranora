'use client';

/**
 * apps/web/app/[locale]/components/ReportModal.tsx
 * Task: REV-2 — Shared report flow (reviews, wrong clinic info)
 * Owner: Afridi | Sprint: S6
 *
 * Reusable modal component that calls submit_content_report RPC
 * for any ReportTarget type (review, provider, adoption_listing, etc.)
 */

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Modal, CheckCircle2 } from '@pranora/ui';
import { submitReport } from '@pranora/api';
import type { ReportTarget } from '@pranora/types';
import { SignInNotice } from '../../../components/SignInNotice';
import { useSession } from '../../../hooks/useSession';

type ReviewReportReason =
  | 'fake'
  | 'spam'
  | 'abusive'
  | 'scam'
  | 'inaccurate_info'
  | 'animal_cruelty'
  | 'duplicate'
  | 'other';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
  targetTitle?: string;
  /** Called with the new report UUID on success */
  onSuccess?: (reportId: string) => void;
}

const CLINIC_REASONS: ReviewReportReason[] = [
  'inaccurate_info',
  'fake',
  'duplicate',
  'other',
];

const REVIEW_REASONS: ReviewReportReason[] = [
  'fake',
  'spam',
  'abusive',
  'other',
];

const ALL_REASONS: ReviewReportReason[] = [
  'fake',
  'spam',
  'abusive',
  'scam',
  'inaccurate_info',
  'animal_cruelty',
  'duplicate',
  'other',
];

function reasonsFor(targetType: ReportTarget): ReviewReportReason[] {
  if (targetType === 'provider') return CLINIC_REASONS;
  if (targetType === 'review') return REVIEW_REASONS;
  return ALL_REASONS;
}

const REASON_LABELS_EN: Record<ReviewReportReason, string> = {
  fake: 'Fake or misleading content',
  spam: 'Spam or promotional content',
  abusive: 'Abusive or offensive behavior',
  scam: 'Fraud or payment scam',
  inaccurate_info: 'Wrong info (address, phone, hours)',
  animal_cruelty: 'Animal cruelty or abuse',
  duplicate: 'Duplicate listing',
  other: 'Other reason',
};

const REASON_LABELS_BN: Record<ReviewReportReason, string> = {
  fake: 'ভুয়া বা বিভ্রান্তিকর কন্টেন্ট',
  spam: 'স্প্যাম বা প্রচারমূলক কন্টেন্ট',
  abusive: 'আপত্তিজনক বা অশালীন আচরণ',
  scam: 'প্রতারণা বা আর্থিক জালিয়াতি',
  inaccurate_info: 'ভুল তথ্য (ঠিকানা, ফোন, সময়)',
  animal_cruelty: 'প্রাণী নির্যাতন বা অপব্যবহার',
  duplicate: 'একই তথ্যের পুনরাবৃত্তি',
  other: 'অন্যান্য কারণ',
};

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  targetTitle,
  onSuccess,
}: ReportModalProps) {
  const { isBangla } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();

  const [selectedReason, setSelectedReason] = useState<ReviewReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasons = reasonsFor(targetType);
  const reasonLabels = isBangla ? REASON_LABELS_BN : REASON_LABELS_EN;

  const modalTitle =
    targetType === 'review'
      ? isBangla
        ? 'রিভিউ রিপোর্ট করুন'
        : 'Report Review'
      : targetType === 'provider'
        ? isBangla
          ? 'ভুল ক্লিনিক তথ্য রিপোর্ট করুন'
          : 'Report Inaccurate Clinic Info'
        : isBangla
          ? 'কন্টেন্ট রিপোর্ট করুন'
          : 'Report Content';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReason) return;

    setSubmitting(true);
    setError(null);

    try {
      // Demo mode has nothing to save to
      const reportId = isLive
        ? (
            await submitReport(supabase, {
              targetType,
              targetId,
              reason: selectedReason,
              details: details.trim() || undefined,
            })
          ).reportId
        : 'demo-report';

      setSubmitted(true);
      onSuccess?.(reportId);

      setTimeout(() => {
        onClose();
        setSubmitted(false);
        setSelectedReason('');
        setDetails('');
      }, 2000);
    } catch {
      setError(
        isBangla
          ? 'রিপোর্ট জমা দিতে ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'
          : 'Failed to submit report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
    setSelectedReason('');
    setDetails('');
    setError(null);
    setSubmitted(false);
  };

  if (!open) return null;

  return (
    <Modal isOpen={open} onClose={handleClose}>
      <div className="p-6 max-w-md w-full">
        {/* Header */}
        <h2 className="text-lg font-bold text-content-primary mb-1">
          {modalTitle}
        </h2>
        {targetTitle && (
          <p className="text-sm text-content-secondary mb-4 truncate">
            {isBangla ? 'বিষয়:' : 'Target:'} <span className="font-medium">{targetTitle}</span>
          </p>
        )}

        {needsSignIn ? (
          <SignInNotice />
        ) : submitted ? (
          /* Success state */
          <div className="text-center py-6">
            <div className="text-4xl mb-3"><CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
            <p className="text-accent font-semibold text-base">
              {isBangla ? 'রিপোর্ট জমা হয়েছে!' : 'Report Submitted!'}
            </p>
            <p className="text-sm text-content-secondary mt-1">
              {targetType === 'provider'
                ? isBangla
                  ? 'আমাদের দল ক্লিনিকের তথ্য যাচাই করবে।'
                  : 'Our team will verify and update the clinic information.'
                : isBangla
                  ? 'আমাদের মডারেশন দল ২৪ ঘণ্টার মধ্যে পর্যালোচনা করবে।'
                  : 'Our moderation team will review this within 24 hours.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {/* Reason selection */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-content-primary mb-2">
                {isBangla ? 'রিপোর্টের কারণ *' : 'Reason for reporting *'}
              </label>
              <div className="space-y-2">
                {reasons.map((r) => (
                  <label
                    key={r}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedReason === r
                        ? 'border-stroke-active bg-app-elevated'
                        : 'border-stroke-subtle hover:border-stroke-medium'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={r}
                      checked={selectedReason === r}
                      onChange={() => setSelectedReason(r)}
                      className="text-content-primary"
                    />
                    <span className="text-sm text-content-primary">
                      {reasonLabels[r]}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Optional details */}
            <div className="mb-4">
              <label htmlFor="report-modal-1" className="block text-sm font-medium text-content-primary mb-1">
                {isBangla ? 'অতিরিক্ত বিবরণ (ঐচ্ছিক)' : 'Additional details (optional)'}
              </label>
              <textarea id="report-modal-1"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={
                  isBangla
                    ? 'সমস্যাটি আরও বিস্তারিত বর্ণনা করুন...'
                    : 'Describe the issue in more detail...'
                }
                className="w-full border border-stroke-medium rounded-lg px-3 py-2 text-sm bg-app-card text-content-primary placeholder-content-secondary focus:outline-none focus:ring-2 focus:ring-stroke-focus resize-none"
              />
              <p className="text-xs text-content-secondary mt-1 text-right">{formatNumber(details.length, isBangla ? 'bn' : 'en')}/1000</p>
            </div>

            {/* Error */}
            {error && (
              <p className="text-sm text-danger mb-3 bg-danger-soft px-3 py-2 rounded">
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClose}
                disabled={submitting}
              >
                {isBangla ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!selectedReason || submitting}
              >
                {submitting
                  ? isBangla
                    ? 'জমা দেওয়া হচ্ছে...'
                    : 'Submitting...'
                  : isBangla
                    ? 'রিপোর্ট জমা দিন'
                    : 'Submit Report'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
