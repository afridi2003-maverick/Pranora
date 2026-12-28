'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  editAdoptionListing,
  getMyAdoptionListings,
  isEditableListing,
  setAdoptionListingPublished,
  type AdoptionListingRow,
} from '@pranora/api';
import { pickLocale, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal, Input, Modal, Textarea } from '@pranora/ui';
import { EditAdoptionListingSchema, type EditAdoptionListingInput } from '@pranora/validation';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { districtOptions } from '../../lib/districts';
import { CheckField } from '../provider/CheckField';
import { PhotoField } from '../provider/PhotoField';
import { SelectField } from '../provider/SelectField';
import { MOCK_ADOPTION_LISTINGS } from './mockData';

/** The animals this person has posted for adoption. */
export function MyListings() {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [listings, setListings, loadState] = useLiveData<AdoptionListingRow[]>(
    (client) => getMyAdoptionListings(client, user!.id),
    { empty: [], sample: () => MOCK_ADOPTION_LISTINGS.slice(0, 2) }
  );
  const [editing, setEditing] = useState<AdoptionListingRow | null>(null);
  const [leaving, setLeaving] = useState<AdoptionListingRow | null>(null);
  const [busy, setBusy] = useState(false);

  /** True when it worked. The demo changes only what is on the screen. */
  async function run(
    listing: AdoptionListingRow,
    action: () => Promise<void>,
    change: Partial<AdoptionListingRow>,
    done: 'saved' | 'withdrawn' | 'published'
  ): Promise<boolean> {
    setBusy(true);
    try {
      if (isLive) {
        await action();
        loadState.reload();
      } else {
        setListings((prev) => prev.map((l) => (l.id === listing.id ? { ...l, ...change } : l)));
      }
      showToast({ type: 'success', message: t(`adoption:mine.${done}`) });
      return true;
    } catch {
      showToast({ type: 'warning', message: t('adoption:mine.failed') });
      return false;
    } finally {
      setBusy(false);
      setLeaving(null);
    }
  }

  const setPublished = (listing: AdoptionListingRow, published: boolean) =>
    run(
      listing,
      () => setAdoptionListingPublished(supabase, user!.id, listing.id, published),
      { status: published ? 'available' : 'withdrawn' },
      published ? 'published' : 'withdrawn'
    );

  const titleOf = (listing: AdoptionListingRow) =>
    pickLocale(listing as unknown as Record<string, unknown>, 'title', locale) ||
    t(`pets:species.${listing.species ?? 'other'}`);

  return (
    <>
      <PageHeading
        title={t('adoption:mine.title')}
        text={t('adoption:mine.text')}
      />
      <Link
        href={`/${locale}/adoption/create`}
        className="inline-flex min-h-[48px] items-center rounded-pill bg-green-600 px-5 text-base font-semibold text-white hover:opacity-90"
      >
        {t('adoption:mine.create')}
      </Link>
      <LoadGate state={loadState}>
        {listings.length === 0 ? (
          <EmptyState title={t('adoption:mine.empty')} />
        ) : (
          <ul className="space-y-3">
            {listings.map((listing) => (
              <li key={listing.id}>
                <Card className="p-4 border-stroke-subtle flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-content-primary break-words">
                      {titleOf(listing)}
                    </p>
                    <p className="text-sm text-content-secondary">
                      {t(`adoption:mine.status.${listing.status}`)}
                    </p>
                  </div>
                  {isEditableListing(listing.status) ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => setEditing(listing)}
                      >
                        {t('adoption:mine.edit')}
                      </Button>
                      {listing.status !== 'available' && (
                        <Button disabled={busy} onClick={() => setPublished(listing, true)}>
                          {t('adoption:mine.publish')}
                        </Button>
                      )}
                      {listing.status !== 'withdrawn' && (
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setLeaving(listing)}
                        >
                          {t('adoption:mine.withdraw')}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-content-secondary">
                      {t(`adoption:mine.${listing.status === 'removed' ? 'removed' : 'locked'}`)}
                    </p>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>

      {editing && (
        <Modal isOpen onClose={() => setEditing(null)} title={titleOf(editing)}>
          <EditForm
            listing={editing}
            busy={busy}
            onSave={async (input) => {
              const worked = await run(
                editing,
                () => editAdoptionListing(supabase, user!.id, editing.id, input),
                input,
                'saved'
              );
              if (worked) setEditing(null);
            }}
          />
        </Modal>
      )}
      {leaving && (
        <ConfirmModal
          isOpen
          loading={busy}
          onClose={() => setLeaving(null)}
          onConfirm={() => void setPublished(leaving, false)}
          title={t('adoption:mine.withdrawTitle')}
          message={t('adoption:mine.withdrawText')}
          confirmLabel={t('adoption:mine.withdraw')}
          cancelLabel={t('common:actions.cancel')}
        />
      )}
    </>
  );
}

function EditForm({
  listing,
  busy,
  onSave,
}: {
  listing: AdoptionListingRow;
  busy: boolean;
  onSave: (input: EditAdoptionListingInput) => Promise<void>;
}) {
  const { t, isBangla } = useLocale();
  const [values, setValues] = useState({
    title_bn: listing.title_bn ?? '',
    title_en: listing.title_en ?? '',
    description_bn: listing.description_bn ?? '',
    description_en: listing.description_en ?? '',
    age: listing.age_months == null ? '' : String(listing.age_months),
    district: String(listing.district_id),
    is_vaccinated: listing.is_vaccinated ?? false,
    is_neutered: listing.is_neutered ?? false,
    photos: listing.photos ?? [],
  });
  const [invalid, setInvalid] = useState<string[]>([]);
  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));
  const errorFor = (field: string, key: string) =>
    invalid.includes(field) ? t(`adoption:mine.errors.${key}`) : undefined;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { age, district, ...rest } = values;
    const result = EditAdoptionListingSchema.safeParse({
      ...rest,
      title_bn: rest.title_bn.trim() || null,
      title_en: rest.title_en.trim() || null,
      description_bn: rest.description_bn.trim() || null,
      description_en: rest.description_en.trim() || null,
      age_months: age.trim() ? Number(toAsciiDigits(age.trim())) : null,
      district_id: Number(district),
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (result.success) void onSave(result.data);
  }

  return (
    <form className="space-y-4" noValidate onSubmit={submit}>
      <Input
        label={t('adoption:mine.titleBn')}
        value={values.title_bn}
        onChange={(e) => set({ title_bn: e.target.value })}
        error={errorFor('title_bn', 'title')}
      />
      <Input
        label={t('adoption:mine.titleEn')}
        value={values.title_en}
        onChange={(e) => set({ title_en: e.target.value })}
        error={errorFor('title_en', 'title')}
      />
      <Textarea
        label={t('adoption:mine.descriptionBn')}
        value={values.description_bn}
        onChange={(e) => set({ description_bn: e.target.value })}
        error={errorFor('description_bn', 'description')}
      />
      <Textarea
        label={t('adoption:mine.descriptionEn')}
        value={values.description_en}
        onChange={(e) => set({ description_en: e.target.value })}
        error={errorFor('description_en', 'description')}
      />
      <Input
        label={t('adoption:mine.age')}
        inputMode="numeric"
        value={values.age}
        onChange={(e) => set({ age: e.target.value })}
        error={errorFor('age_months', 'age')}
      />
      <SelectField
        label={t('adoption:mine.district')}
        value={values.district}
        onChange={(district) => set({ district })}
        options={districtOptions(isBangla).map((d) => ({ value: String(d.id), label: d.name }))}
      />
      <CheckField
        label={t('adoption:mine.vaccinated')}
        checked={values.is_vaccinated}
        onChange={(is_vaccinated) => set({ is_vaccinated })}
      />
      <CheckField
        label={t('adoption:mine.neutered')}
        checked={values.is_neutered}
        onChange={(is_neutered) => set({ is_neutered })}
      />
      <PhotoField
        label={t('adoption:mine.photos')}
        photos={values.photos}
        max={6}
        onChange={(photos) => set({ photos })}
      />
      <Button type="submit" disabled={busy}>
        {t('adoption:mine.save')}
      </Button>
    </form>
  );
}
