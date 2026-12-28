'use client';

/**
 * apps/web/app/[locale]/reviews/report/page.tsx
 * Task: REV-2 — Shared report flow (reviews, wrong clinic info)
 * Owner: Afridi | Sprint: S6
 *
 * Standalone page for reporting a review or provider. Accepts ?targetType= and ?targetId=
 * query params. Used as a deep-link target from notification emails and admin workflows.
 */

import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, AlertTriangle, Search, CheckCircle2 } from '@pranora/ui';
import { submitReport } from '@pranora/api';
import type { ReportTarget } from '@pranora/types';
import { SignInNotice } from '../../../../components/SignInNotice';
import { useSession } from '../../../../hooks/useSession';

type ReviewReportReason =
  | 'fake'
  | 'spam'
  | 'abusive'
  | 'scam'
  | 'inaccurate_info'
  | 'animal_cruelty'
  | 'duplicate'
  | 'other';

const CLINIC_REASONS: ReviewReportReason[] = ['inaccurate_info', 'fake', 'duplicate', 'other'];
const REVIEW_REASONS: ReviewReportReason[] = ['fake', 'spam', 'abusive', 'other'];
const ALL_REASONS: ReviewReportReason[] = [
  'fake', 'spam', 'abusive', 'scam', 'inaccurate_info', 'animal_cruelty', 'duplicate', 'other',
];

function reasonsFor(tt: ReportTarget): ReviewReportReason[] {
  if (tt === 'provider') return CLINIC_REASONS;
  if (tt === 'review') return REVIEW_REASONS;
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

function ReportPageContent() {
  const { isBangla } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const targetType = (searchParams.get('targetType') ?? 'provider') as ReportTarget;
  const targetId = searchParams.get('targetId') ?? '';
  const targetTitle = searchParams.get('title') ?? '';

  const [selectedReason, setSelectedReason] = useState<ReviewReportReason | ''>('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasons = reasonsFor(targetType);
  const reasonLabels = isBangla ? REASON_LABELS_BN : REASON_LABELS_EN;

  const pageTitle =
    targetType === 'review'
      ? isBangla ? 'রিভিউ রিপোর্ট করুন' : 'Report a Review'
      : targetType === 'provider'
        ? isBangla ? 'ভুল ক্লিনিক তথ্য রিপোর্ট করুন' : 'Report Inaccurate Clinic Info'
        : isBangla ? 'কন্টেন্ট রিপোর্ট করুন' : 'Report Content';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReason || !targetId) return;

    setSubmitting(true);
    setError(null);

    try {
      // Demo mode has nothing to save to
      if (isLive) {
        await submitReport(supabase, {
          targetType,
          targetId,
          reason: selectedReason,
          details: details.trim() || undefined,
        });
      }
      setSubmitted(true);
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

  return (
    <main className="min-h-screen bg-app-bg">
      <div className="max-w-lg mx-auto px-4 py-8">
        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-sm text-content-secondary hover:text-content-primary mb-6"
        >
          ← {isBangla ? 'ফিরে যান' : 'Go back'}
        </button>

        <Card className="p-6">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl"><AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <div>
              <h1 className="text-xl font-bold text-content-primary">{pageTitle}</h1>
              {targetTitle && (
                <p className="text-sm text-content-secondary mt-0.5 truncate max-w-sm">
                  {targetTitle}
                </p>
              )}
            </div>
          </div>

          {!targetId ? (
            <div className="text-center py-8 text-content-secondary">
              <p className="text-4xl mb-3"><Search className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></p>
              <p>{isBangla ? 'অবৈধ রিপোর্ট লিঙ্ক।' : 'Invalid report link.'}</p>
            </div>
          ) : needsSignIn ? (
            <SignInNotice />
          ) : submitted ? (
            /* Success */
            <div className="text-center py-8">
              <div className="text-5xl mb-4"><CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
              <h2 className="text-lg font-semibold text-accent mb-2">
                {isBangla ? 'রিপোর্ট জমা হয়েছে!' : 'Report Submitted!'}
              </h2>
              <p className="text-sm text-content-secondary mb-6">
                {targetType === 'provider'
                  ? isBangla
                    ? 'আমাদের দল ক্লিনিকের তথ্য যাচাই করে আপডেট করবে।'
                    : 'Our team will verify and update the clinic information.'
                  : isBangla
                    ? 'আমাদের মডারেশন দল ২৪ ঘণ্টার মধ্যে পর্যালোচনা করবে।'
                    : 'Our moderation team will review this within 24 hours.'}
              </p>
              <Button variant="primary" size="sm" onClick={() => router.back()}>
                {isBangla ? 'ফিরে যান' : 'Go back'}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {/* Reason list */}
              <div className="mb-5">
                <p className="text-sm font-medium text-content-primary mb-3">
                  {isBangla ? 'রিপোর্টের কারণ বেছে নিন *' : 'Select a reason *'}
                </p>
                <div className="space-y-2">
                  {reasons.map((r) => (
                    <label
                      key={r}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        selectedReason === r
                          ? 'border-stroke-active bg-app-elevated shadow-sm'
                          : 'border-stroke-subtle hover:border-stroke-medium'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reason"
                        value={r}
                        checked={selectedReason === r}
                        onChange={() => setSelectedReason(r)}
                        className="accent-primary w-4 h-4 shrink-0"
                      />
                      <span className="text-sm text-content-primary">
                        {reasonLabels[r]}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Details */}
              <div className="mb-5">
                <label htmlFor="report-1" className="block text-sm font-medium text-content-primary mb-1">
                  {isBangla ? 'অতিরিক্ত বিবরণ (ঐচ্ছিক)' : 'Additional details (optional)'}
                </label>
                <textarea id="report-1"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={1000}
                  rows={4}
                  placeholder={
                    isBangla
                      ? 'সমস্যাটি আরও বিস্তারিত বর্ণনা করুন...'
                      : 'Describe the issue in more detail (address change, wrong phone, etc.)...'
                  }
                  className="w-full border border-stroke-medium rounded-xl px-3 py-2.5 text-sm bg-app-card text-content-primary placeholder-content-secondary focus:outline-none focus:ring-2 focus:ring-stroke-focus resize-none"
                />
                <p className="text-xs text-content-secondary mt-1 text-right">{formatNumber(details.length, isBangla ? 'bn' : 'en')}/1000</p>
              </div>

              {/* Disclaimer */}
              <p className="text-xs text-content-secondary mb-5 bg-app-elevated rounded-lg p-3">
                {isBangla
                  ? 'মিথ্যা রিপোর্ট করা প্রাণোরার নীতি লঙ্ঘন এবং আপনার অ্যাকাউন্ট স্থগিত হতে পারে।'
                  : 'False reports violate Pranora\'s community guidelines and may result in account suspension.'}
              </p>

              {error && (
                <div className="mb-4 px-3 py-2 bg-danger-soft rounded-lg">
                  <p className="text-sm text-danger">{error}</p>
                </div>
              )}

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="flex-1"
                  onClick={() => router.back()}
                  disabled={submitting}
                >
                  {isBangla ? 'বাতিল' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  disabled={!selectedReason || submitting}
                >
                  {submitting
                    ? isBangla ? 'জমা দেওয়া হচ্ছে...' : 'Submitting...'
                    : isBangla ? 'রিপোর্ট জমা দিন' : 'Submit Report'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </main>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-app-bg" />}>
      <ReportPageContent />
    </Suspense>
  );
}
