import React, { useState } from 'react';
import { accountErrorKey, getProfile, saveMyAccount, type ProfileRow } from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { AccountInputSchema } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { PhotoField } from '../../components/PhotoField';
import { SwitchRow } from '../../components/SwitchRow';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { photosToSend } from '../../lib/photos';
import { DistrictPicker } from '../adoption/common';
import { Btn, Card, Notice, Page, Row, Txt } from '../payments/kit';
import { AuthField } from './AuthForm';

/** A person's own name, number, district and photo. */
export function AccountScreen() {
  const { t } = useLocale();
  const { user, profile } = useSession();
  const [saved, state] = useLiveData<ProfileRow | null>((client) => getProfile(client, user!.id), {
    empty: null,
    sample: profile,
  });
  return (
    <LoadGate state={state}>
      <Page title={t('dash-consumer:account.title')} subtitle={t('dash-consumer:account.text')}>
        {saved && <Form saved={saved} save={state.save} />}
      </Page>
    </LoadGate>
  );
}

function Form({ saved, save }: { saved: ProfileRow; save: LiveState['save'] }) {
  const { t } = useLocale();
  const { user, reloadProfile } = useSession();
  const [name, setName] = useState(saved.full_name ?? '');
  const [phone, setPhone] = useState(saved.phone ?? '');
  const [district, setDistrict] = useState<number | null>(saved.district_id ?? null);
  const [sms, setSms] = useState(saved.sms_opt_in ?? false);
  const [photos, setPhotos] = useState(saved.avatar_url ? [saved.avatar_url] : []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const text = (key: string) => t(`dash-consumer:account.${key}`);
  const errorFor = (field: string) => (invalid.includes(field) ? text(`errors.${field}`) : undefined);

  const submit = async () => {
    setNotice(null);
    setSaving(true);
    try {
      const typedPhone = toAsciiDigits(phone.trim());
      const result = AccountInputSchema.safeParse({
        full_name: name,
        // An account without a number may stay without one, but a number is not removed here
        phone: !typedPhone && !saved.phone ? null : typedPhone,
        district_id: district,
        sms_opt_in: sms,
        avatar_url: photosToSend(photos)[0] ?? null,
      });
      setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
      if (!result.success) return;
      const { error } = await save(
        async (client) => {
          await saveMyAccount(client, user!.id, result.data);
        },
        (cause) => text(accountErrorKey(cause))
      );
      setNotice(error ?? text('saved'));
      if (!error) await reloadProfile();
    } catch {
      setNotice(text('errors.avatar_url'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <AuthField
        label={text('name')}
        autoCapitalize="words"
        value={name}
        onChangeText={setName}
        error={errorFor('full_name')}
      />
      <AuthField
        label={text('phone')}
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
        error={errorFor('phone')}
      />
      {saved.email && (
        <>
          <Row label={text('email')} value={saved.email} />
          <Txt tone="textSecondary">{text('emailNote')}</Txt>
        </>
      )}
      <Txt bold>{text('district')}</Txt>
      <DistrictPicker value={district} onChange={setDistrict} />
      <PhotoField
        photos={photos}
        setPhotos={setPhotos}
        onBusy={setPhotoBusy}
        disabled={saving}
        max={1}
        hint={text('photo')}
      />
      <SwitchRow label={text('sms')} value={sms} onChange={setSms} />
      <Notice text={notice} />
      <Btn
        label={text(saving ? 'saving' : 'save')}
        disabled={saving || photoBusy}
        onPress={() => void submit()}
      />
    </Card>
  );
}
