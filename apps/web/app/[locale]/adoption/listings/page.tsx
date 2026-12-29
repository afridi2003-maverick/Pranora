'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, ConfirmModal, Plus } from '@pranora/ui';
import { changeListingStatus, getMyAdoptionListings, type AdoptionListingRow } from '@pranora/api';
import { EmptyState, PageHeading } from '../../../../components/dashboard';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';
import { formatAge, MOCK_ADOPTION_LISTINGS } from '../../../../features/adoption';
import { useLiveData } from '../../../../hooks/useLiveData';
import { useSession } from '../../../../hooks/useSession';

const SAMPLE = MOCK_ADOPTION_LISTINGS.slice(0, 3).map((listing, index) =>
  index === 0 ? { ...listing, status: 'draft' as const } : listing
);

export default function MyAdoptionListingsPage() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [listings, setListings, loadState] = useLiveData<AdoptionListingRow[]>(
    (client) => getMyAdoptionListings(client, user!.id),
    { empty: [], sample: SAMPLE }
  );
  const [askedId, setAskedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  const change = async (id: string, status: 'available' | 'withdrawn') => {
    setBusyId(id);
    setFailedId(null);
    try {
      if (isLive) await changeListingStatus(supabase, id, status);
      setListings((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
      showToast({
        type: 'success',
        message: t(status === 'available' ? 'adoption:mine.published' : 'adoption:mine.withdrawn'),
      });
    } catch {
      setFailedId(id);
    } finally {
      setBusyId(null);
      setAskedId(null);
    }
  };

  const addButton = (
    <Button
      variant="primary"
      leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
      onClick={() => router.push(`/${locale}/adoption/create`)}
    >
      {t('adoption:listing.create')}
    </Button>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 text-content-primary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading title={t('adoption:mine.title')} text={t('adoption:mine.text')} />
        {loadState.status === 'ready' && listings.length > 0 && addButton}
      </div>

      <LoadGate state={loadState}>
        {listings.length === 0 ? (
          <EmptyState title={t('adoption:mine.empty')} action={addButton} />
        ) : (
          <ul className="space-y-4">
            {listings.map((listing) => {
              const title =
                (isBangla ? listing.title_bn || listing.title_en : listing.title_en || listing.title_bn) ||
                t('adoption:listing.untitled');
              const isDraft = listing.status === 'draft';
              return (
                <li key={listing.id}>
                  <Card className="space-y-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={listing.photos[0] || '/images/no-pet-photo.svg'}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded-xl border border-stroke-subtle object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words text-base font-bold">{title}</h2>
                        <p className="text-sm text-content-secondary">
                          {t(`pets:species.${listing.species}`)} · {formatAge(listing.age_months, isBangla)}
                        </p>
                      </div>
                      <Chip
                        variant="status"
                        statusType={listing.status === 'available' ? 'confirmed' : isDraft ? 'pending' : 'neutral'}
                        label={t(`adoption:listing.status.${listing.status}`)}
                      />
                    </div>

                    {failedId === listing.id && (
                      <p role="alert" className="text-sm text-danger">
                        {t('common:load.actionFailed')}
                      </p>
                    )}

                    {(isDraft || listing.status === 'available') && (
                      <div className="flex flex-wrap justify-end gap-2 border-t border-stroke-subtle pt-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => setAskedId(listing.id)}
                        >
                          {t('adoption:listing.withdraw')}
                        </Button>
                        {isDraft && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => change(listing.id, 'available')}
                          >
                            {t('adoption:mine.publish')}
                          </Button>
                        )}
                      </div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </LoadGate>

      <ConfirmModal
        isOpen={askedId !== null}
        onClose={() => setAskedId(null)}
        onConfirm={() => askedId && change(askedId, 'withdrawn')}
        title={t('adoption:mine.withdrawTitle')}
        message={t('adoption:mine.withdrawText')}
        confirmLabel={t('adoption:listing.withdraw')}
        cancelLabel={t('common:actions.cancel')}
        loading={busyId !== null}
      />
    </div>
  );
}
