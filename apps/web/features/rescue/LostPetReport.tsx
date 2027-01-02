'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { closeLostNotice, createAnimalReport, listMyLostNotices, listMyPets, type CreateReportPayload, type PetRow } from '@pranora/api';
import { formatDate, useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { SignInNotice } from '../../components/SignInNotice';
import { useCanReportLost } from '../../hooks/useCanReportLost';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { CloseNoticeModal } from './CloseNoticeModal';
import { AnimalReportForm } from './AnimalReportForm';
import { ReportSightings } from './ReportSightings';
import { SAMPLE_PETS } from './samplePets';

type Notice = Awaited<ReturnType<typeof listMyLostNotices>>[number];

/** An owner tells everyone about a lost pet. It goes on the board of notices, not to the rescue team. */
export function LostPetReport() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive, isLoading, isAuthenticated } = useSession();
  const canReport = useCanReportLost();
  const [isSent, setIsSent] = useState(false);
  const [closing, setClosing] = useState<Notice | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The form works without them, so a failed load is no reason to hide it
  const [pets] = useLiveData<PetRow[]>(
    async (client) => {
      const { data, error } = await listMyPets(client);
      if (error) throw error;
      return data;
    },
    { empty: [], sample: SAMPLE_PETS }
  );
  const [notices, setNotices, noticesState] = useLiveData<Notice[]>(
    (client) => listMyLostNotices(client, user!.id),
    {
      empty: [],
      sample: () => [{ id: 'demo-lost-1', species: 'dog', created_at: new Date().toISOString() }],
    }
  );

  async function submit(payload: CreateReportPayload) {
    if (isLive && !user) return { error: t('rescue:report.signIn') };
    setIsSubmitting(true);
    try {
      if (isLive && user) {
        const created = await createAnimalReport(supabase, user.id, payload);
        setNotices((prev) => [created, ...prev]);
      }
      setIsSent(true);
      return {};
    } catch (err) {
      console.error('The notice was not posted', err);
      return { error: t('rescue:report.failed') };
    } finally {
      setIsSubmitting(false);
    }
  }

  const heading = (
    <PageHeading title={t('dash-consumer:links.reportLost')} text={t('rescue:lost.text')} />
  );

  if (isLoading) return heading;

  if (!canReport) {
    return (
      <>
        {heading}
        <EmptyState
          title={t('rescue:report.ownersOnly')}
          action={
            <Link
              href={`/${locale}/onboarding/roles`}
              className="inline-flex min-h-[48px] items-center font-semibold text-accent hover:underline"
            >
              {t('rescue:report.becomeOwner')}
            </Link>
          }
        />
      </>
    );
  }

  return (
    <div className="space-y-6 text-content-primary">
      {heading}
      {isSent ? (
        <div role="status">
          <EmptyState
            title={t('rescue:lost.sent')}
            text={t('rescue:lost.sentText')}
            action={
              <div className="flex flex-wrap items-center justify-center gap-4">
                <Link
                  href={`/${locale}/rescue/lost-found`}
                  className="inline-flex min-h-[48px] items-center font-semibold text-accent hover:underline"
                >
                  {t('rescue:lost.see')}
                </Link>
                <Button variant="secondary" onClick={() => setIsSent(false)}>
                  {t('rescue:lost.another')}
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-stroke-subtle bg-app-card p-5 shadow-1 sm:p-6">
          {isLive && !isAuthenticated && (
            <SignInNotice message={t('rescue:report.signIn')} className="mb-6" />
          )}
          <AnimalReportForm isLostPet userPets={pets} onSubmit={submit} isSubmitting={isSubmitting} />
        </div>
      )}

      {isAuthenticated && (
        <LoadGate state={noticesState}>
          {notices.length > 0 && (
            <section className="space-y-6">
              <h2 className="text-xl font-bold">{t('rescue:lost.mine')}</h2>
              {notices.map((notice) => (
                <div key={notice.id} className="space-y-3">
                  <ReportSightings
                    reportId={notice.id}
                    title={t('rescue:lost.item', {
                      species: t(`pets:species.${notice.species}`),
                      date: formatDate(notice.created_at, locale),
                    })}
                  />
                  <Button variant="secondary" onClick={() => setClosing(notice)}>
                    {t('rescue:lost.found')}
                  </Button>
                </div>
              ))}
            </section>
          )}
        </LoadGate>
      )}
      {closing && (
        <CloseNoticeModal
          title={t('rescue:lost.foundTitle')}
          text={t('rescue:lost.foundText')}
          action={t('rescue:lost.found')}
          onCancel={() => setClosing(null)}
          onConfirm={async () => {
            if (isLive) await closeLostNotice(supabase, closing.id);
            setNotices((prev) => prev.filter((row) => row.id !== closing.id));
            setClosing(null);
          }}
        />
      )}
    </div>
  );
}
