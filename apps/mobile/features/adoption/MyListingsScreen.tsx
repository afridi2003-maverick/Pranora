import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  editAdoptionListing,
  getMyAdoptionListings,
  isEditableListing,
  setAdoptionListingPublished,
  type AdoptionListingRow,
} from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { EditAdoptionListingSchema, type EditAdoptionListingInput } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { PhotoField } from '../../components/PhotoField';
import { SwitchRow } from '../../components/SwitchRow';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { photosToSend } from '../../lib/photos';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Dialog, Notice, Page, Txt } from '../payments/kit';
import { DistrictPicker, useListingText } from './common';

/** The animals this person has posted for adoption. */
export function MyListingsScreen() {
  const { t } = useLocale();
  const { user } = useSession();
  const router = useRouter();
  const listingText = useListingText();
  const [listings, state] = useLiveData<AdoptionListingRow[]>(
    (client) => getMyAdoptionListings(client, user!.id),
    { empty: [], sample: [] }
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<AdoptionListingRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = (key: string) => t(`adoption:mine.${key}`);

  const setPublished = async (listing: AdoptionListingRow, published: boolean) => {
    setBusy(true);
    setNotice(null);
    const { error } = await state.save(
      (client) => setAdoptionListingPublished(client, user!.id, listing.id, published),
      () => text('failed')
    );
    setBusy(false);
    setLeaving(null);
    setNotice(error ?? text(published ? 'published' : 'withdrawn'));
  };

  /** True when it was saved. */
  const edit = async (id: string, input: EditAdoptionListingInput) => {
    setBusy(true);
    setNotice(null);
    const { error } = await state.save(
      (client) => editAdoptionListing(client, user!.id, id, input),
      () => text('failed')
    );
    setBusy(false);
    if (error) return error;
    setEditing(null);
    setNotice(text('saved'));
    return null;
  };

  return (
    <LoadGate state={state}>
      <Page title={text('title')} subtitle={text('text')}>
        <Notice text={notice} />
        <Btn label={text('create')} onPress={() => router.navigate('/adoption/create' as never)} />
        {listings.length === 0 && (
          <Card>
            <Txt>{text('empty')}</Txt>
          </Card>
        )}
        {listings.map((listing) => (
          <Card key={listing.id}>
            <Txt size={16} bold>
              {listingText.title(listing)}
            </Txt>
            <Txt tone="textSecondary">{text(`status.${listing.status}`)}</Txt>
            {!isEditableListing(listing.status) ? (
              <Txt tone="textSecondary">{text(listing.status === 'removed' ? 'removed' : 'locked')}</Txt>
            ) : editing === listing.id ? (
              <EditForm
                listing={listing}
                busy={busy}
                onSave={(input) => edit(listing.id, input)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <>
                <Btn kind="secondary" label={text('edit')} disabled={busy} onPress={() => setEditing(listing.id)} />
                {listing.status !== 'available' && (
                  <Btn label={text('publish')} disabled={busy} onPress={() => void setPublished(listing, true)} />
                )}
                {listing.status !== 'withdrawn' && (
                  <Btn
                    kind="secondary"
                    label={text('withdraw')}
                    disabled={busy}
                    onPress={() => setLeaving(listing)}
                  />
                )}
              </>
            )}
          </Card>
        ))}
        {leaving && (
          <Dialog title={text('withdrawTitle')} onClose={() => setLeaving(null)}>
            <Txt>{text('withdrawText')}</Txt>
            <Btn
              kind="danger"
              label={text('withdraw')}
              disabled={busy}
              onPress={() => void setPublished(leaving, false)}
            />
            <Btn
              kind="secondary"
              label={t('common:actions.cancel')}
              disabled={busy}
              onPress={() => setLeaving(null)}
            />
          </Dialog>
        )}
      </Page>
    </LoadGate>
  );
}

function EditForm({
  listing,
  busy,
  onSave,
  onCancel,
}: {
  listing: AdoptionListingRow;
  busy: boolean;
  /** Gives the message to show when it failed. */
  onSave: (input: EditAdoptionListingInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const [values, setValues] = useState({
    title_bn: listing.title_bn ?? '',
    title_en: listing.title_en ?? '',
    description_bn: listing.description_bn ?? '',
    description_en: listing.description_en ?? '',
    age_months: listing.age_months == null ? '' : String(listing.age_months),
  });
  const [district, setDistrict] = useState<number | null>(listing.district_id);
  const [vaccinated, setVaccinated] = useState(listing.is_vaccinated ?? false);
  const [neutered, setNeutered] = useState(listing.is_neutered ?? false);
  const [photos, setPhotos] = useState(listing.photos ?? []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const text = (key: string) => t(`adoption:mine.${key}`);

  const field = (name: keyof typeof values, label: string, error: string) => ({
    label: text(label),
    value: values[name],
    onChangeText: (value: string) => setValues((prev) => ({ ...prev, [name]: value })),
    error: invalid.includes(name) ? text(`errors.${error}`) : undefined,
  });

  const submit = async () => {
    setProblem(null);
    let stored: string[];
    try {
      stored = photosToSend(photos);
    } catch {
      setProblem(t('common:photo.notSent'));
      return;
    }
    const result = EditAdoptionListingSchema.safeParse({
      title_bn: values.title_bn.trim() || null,
      title_en: values.title_en.trim() || null,
      description_bn: values.description_bn.trim() || null,
      description_en: values.description_en.trim() || null,
      age_months: values.age_months.trim() ? Number(toAsciiDigits(values.age_months.trim())) : null,
      // The picker is empty between choosing a division and a district; the saved one then stays
      district_id: district ?? listing.district_id,
      is_vaccinated: vaccinated,
      is_neutered: neutered,
      photos: stored,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (result.success) setProblem(await onSave(result.data));
  };

  return (
    <>
      <AuthField {...field('title_bn', 'titleBn', 'title')} />
      <AuthField {...field('title_en', 'titleEn', 'title')} autoCapitalize="sentences" />
      <AuthField {...field('description_bn', 'descriptionBn', 'description')} multiline />
      <AuthField {...field('description_en', 'descriptionEn', 'description')} autoCapitalize="sentences" multiline />
      <AuthField {...field('age_months', 'age', 'age')} keyboardType="number-pad" />
      <Txt bold>{text('district')}</Txt>
      <DistrictPicker value={district} onChange={setDistrict} />
      <SwitchRow label={text('vaccinated')} value={vaccinated} onChange={setVaccinated} />
      <SwitchRow label={text('neutered')} value={neutered} onChange={setNeutered} />
      <PhotoField photos={photos} setPhotos={setPhotos} onBusy={setPhotoBusy} disabled={busy} hint={text('photos')} />
      <Notice text={problem} />
      <Btn label={text('save')} disabled={busy || photoBusy} onPress={() => void submit()} />
      <Btn kind="secondary" label={t('common:actions.cancel')} disabled={busy} onPress={onCancel} />
    </>
  );
}
