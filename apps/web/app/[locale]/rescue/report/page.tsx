'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Check, Search, Siren } from '@pranora/ui';
import { AnimalReportForm } from '../../../../features/rescue';
import { useRescueAction } from '../../../../features/admin-rescue';
import { createAnimalReport, type CreateReportPayload } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { SignInNotice } from '../../../../components/SignInNotice';
import { PageHeading, useWorkRole } from '../../../../components/dashboard';

export default function RescueReportPage() {
  const router = useRouter();
  const { t, isBangla, locale } = useLocale();
  const { supabase, user, roles, isLive, isAuthenticated, isLoading } = useSession();
  const reviewReport = useRescueAction();
  const isInDashboard = useWorkRole() !== null;
  const [submittedReportId, setSubmittedReportId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (
    payload: CreateReportPayload
  ): Promise<{ error?: string; reportId?: string }> => {
    setIsSubmitting(true);
    try {
      if (isLive) {
        // Never claim a report was sent when nobody received it
        if (!isAuthenticated || !user) return { error: t('rescue:report.signIn') };
        const created = await createAnimalReport(supabase, user.id, payload);
        // An admin's own report needs no review. If this fails it is saved, and waits in the queue.
        const isAdmin = roles.some(
          (r) => (r.role === 'admin' || r.role === 'superadmin') && r.status === 'verified'
        );
        if (isAdmin) {
          await reviewReport({ reportId: created.id, accept: true }).catch((err) =>
            console.error('The report waits in the queue', err)
          );
        }
        setSubmittedReportId(created.id);
        return { reportId: created.id };
      }

      // Demo mode only
      await new Promise((resolve) => setTimeout(resolve, 400));
      const generatedId = `rep-${Date.now().toString(36)}`;
      setSubmittedReportId(generatedId);
      return { reportId: generatedId };
    } catch (err: unknown) {
      console.error('Animal report failed:', err);
      return { error: t('rescue:report.failed') };
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedReportId(null);
  };

  return (
    <div className="text-content-primary">
      <div className="mb-6">
        {isInDashboard ? (
          <PageHeading
            title={t('dash-work:rescuer.reportPage.title')}
            text={t('dash-work:rescuer.reportPage.text')}
          />
        ) : (
          <PageHeading title={t('rescue:report.title')} text={t('rescue:report.subtitle')} />
        )}
      </div>
      {/* Emergency Notice Banner */}
      <div className="mb-6 p-4 rounded-xl border border-danger-line bg-danger-soft flex items-start gap-3">
        <Siren className="h-6 w-6 shrink-0 text-danger" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold text-danger">
            {isBangla ? 'জরুরি উদ্ধার ও প্রাথমিক সতর্কতা' : 'Urgent Emergency Notice'}
          </h2>
          <p className="text-sm text-danger mt-0.5">
            {isBangla
              ? 'প্রাণীর জীবন যদি অবিলম্বে ঝুঁকিপূর্ণ হয় তবে জাতীয় জরুরি সেবা ৯৯৯ অথবা নিকটস্থ ভেটেরিনারি হাসপাতালে তাৎক্ষণিক কল করুন।'
              : 'If an animal is critically wounded or facing immediate life threat, contact emergency helpline (999) or local vet directly.'}
          </p>
        </div>
      </div>

      {submittedReportId ? (
        <Card className="p-8 text-center max-w-xl mx-auto border-stroke-medium bg-app-card shadow-sm">
          <div className="w-16 h-16 bg-app-tinted text-accent rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-accent mb-2">
            {isBangla ? 'রিপোর্টটি সফলভাবে জমা হয়েছে' : 'Report Submitted Successfully'}
          </h2>
          <p className="text-sm text-content-secondary mb-4">
            {isBangla
              ? 'আমাদের দল ও নিকটস্থ রেসকিউ স্বেচ্ছাসেবকরা অবিলম্বে তথ্যটি যাচাই করবেন।'
              : 'Our verified responder network and local shelters have been notified for review.'}
          </p>

          <div className="inline-block px-4 py-2 bg-app-elevated rounded-lg break-all text-sm font-mono text-content-primary mb-6">
            {isBangla ? 'রিপোর্ট ট্র্যাকিং আইডি: ' : 'Report ID: '}
            <span className="font-bold">{submittedReportId}</span>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              onClick={() => router.push(`/${locale}/rescue/status?id=${submittedReportId}`)}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              {isBangla ? 'অগ্রগতি ট্র্যাক করুন' : 'Track Status'}
            </Button>
            <Button variant="secondary" onClick={handleReset}>
              {isBangla ? 'নতুন রিপোর্ট করুন' : 'Submit Another Report'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="bg-app-card rounded-2xl border border-stroke-subtle p-5 shadow-1 sm:p-6">
          {isLive && !isLoading && !isAuthenticated && (
            <SignInNotice message={t('rescue:report.signIn')} className="mb-6" />
          )}

          <AnimalReportForm onSubmit={handleSubmit} isSubmitting={isSubmitting} />
        </div>
      )}
    </div>
  );
}
