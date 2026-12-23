'use client';

import React, { useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { ReportStatusTracker } from '../../../../features/rescue';
import { getMyReportStatus, type MyReportStatusResponse } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';

const MOCK_REPORTS: Record<string, MyReportStatusResponse> = {
  'rep-demo-1': {
    reportId: 'rep-demo-1',
    kind: 'injured',
    species: 'dog',
    status: 'under_review',
    statusBn: 'দেখা হচ্ছে',
    statusEn: 'Under Review',
    urgency: 'critical',
    areaText: 'Mirpur 10, Near Roundabout, Dhaka',
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(), // 45 mins ago
    updatedAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  'rep-demo-2': {
    reportId: 'rep-demo-2',
    kind: 'lost',
    species: 'cat',
    status: 'rescue_in_progress',
    statusBn: 'উদ্ধার চলছে',
    statusEn: 'Rescue in Progress',
    urgency: 'high',
    areaText: 'Dhanmondi 27, Dhaka',
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  'rep-demo-3': {
    reportId: 'rep-demo-3',
    kind: 'found',
    species: 'cat',
    status: 'closed',
    statusBn: 'শেষ',
    statusEn: 'Closed',
    urgency: 'medium',
    areaText: 'Uttara Sector 7, Dhaka',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default function RescueStatusPage() {
  const { t, isBangla, locale } = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { supabase, isLive, needsSignIn } = useSession();
  const initialId = searchParams.get('id');

  const [initialReport, , loadState] = useLiveData<MyReportStatusResponse | null>(
    async (client) => (initialId && UUID.test(initialId) ? getMyReportStatus(client, initialId) : null),
    {
      empty: null,
      sample: () => (initialId && MOCK_REPORTS[initialId]) || null,
      deps: [initialId],
      requireAuth: Boolean(initialId),
    }
  );

  const fetchReport = useCallback(
    async (reportId: string): Promise<MyReportStatusResponse | null> => {
      if (!isLive) return MOCK_REPORTS[reportId] ?? null;
      if (needsSignIn) throw new Error(t('common:signInNotice.message'));
      if (!UUID.test(reportId)) return null;
      try {
        return await getMyReportStatus(supabase, reportId);
      } catch {
        throw new Error(t('common:load.failed'));
      }
    },
    [isLive, needsSignIn, supabase, t]
  );

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 text-foreground">
      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
            🔍 {isBangla ? 'রিপোর্ট ট্র্যাকার' : 'Rescue Report Tracker'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1 max-w-lg mx-auto">
            {isBangla
              ? 'রিপোর্ট দাখিলের পর এর অগ্রগতি ও উদ্ধার কার্যক্রম সরাসরি পর্যবেক্ষণ করুন।'
              : 'Track real-time progress and verification stages for your animal rescue reports.'}
          </p>
        </div>

        <LoadGate state={loadState}>
        <ReportStatusTracker
          key={initialId ?? ''}
          initialReport={initialReport}
          onSearch={fetchReport}
          onNewReport={() => router.push(`/${locale}/rescue/report`)}
        />
        </LoadGate>
      </main>
    </div>
  );
}
