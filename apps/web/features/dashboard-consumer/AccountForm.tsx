'use client';

import React, { useState } from 'react';
import { accountErrorKey, getProfile, saveMyAccount, type ProfileRow } from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { AccountInputSchema } from '@pranora/validation';
import { PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { districtOptions } from '../../lib/districts';
import { CheckField } from '../provider/CheckField';
import { PhotoField } from '../provider/PhotoField';
import { SelectField } from '../provider/SelectField';

/** A person's own name, number, district and photo. */
export function AccountForm() {
  const { t } = useLocale();
  const { user, profile } = useSession();
  const [saved, , loadState] = useLiveData<ProfileRow | null>(
    (client) => getProfile(client, user!.id),
    { empty: null, sample: () => profile }
  );
  return (
    <>
      <PageHeading
        title={t('dash-consumer:account.title')}
        text={t('dash-consumer:account.text')}
      />
      <LoadGate state={loadState}>{saved && <Form saved={saved} />}</LoadGate>
    </>
  );
}

function Form({ saved }: { saved: ProfileRow }) {
  const { t, isBangla } = useLocale();
  const { supabase, user, isLive, refreshSession } = useSession();
  const { showToast } = useToast();
  const [name, setName] = useState(saved.full_name ?? '');
  const [phone, setPhone] = useState(saved.phone ?? '');
  const [district, setDistrict] = useState(String(saved.district_id ?? ''));
  const [sms, setSms] = useState(saved.sms_opt_in ?? false);
  const [photos, setPhotos] = useState(saved.avatar_url ? [saved.avatar_url] : []);
  const [invalid, setInvalid] = useState<string[]>([]);
  const formRef = useFocusFirstError<HTMLFormElement>(invalid);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const errorFor = (field: string) =>
    invalid.includes(field) ? t(`dash-consumer:account.errors.${field}`) : undefined;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setProblem(null);
    const typedPhone = toAsciiDigits(phone.trim());
    const result = AccountInputSchema.safeParse({
      full_name: name,
      // An account without a number may stay without one, but a number is not removed here
      phone: !typedPhone && !saved.phone ? null : typedPhone,
      district_id: district ? Number(district) : null,
      sms_opt_in: sms,
      avatar_url: photos[0] ?? null,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (!result.success) return;
    setSaving(true);
    try {
      if (isLive) {
        await saveMyAccount(supabase, user!.id, result.data);
        await refreshSession();
      }
      showToast({ type: 'success', message: t('dash-consumer:account.saved') });
    } catch (cause) {
      // Not the whole error: its details can hold a phone number
      console.error('Could not save the account:', (cause as Error | null)?.message);
      setProblem(t(`dash-consumer:account.${accountErrorKey(cause)}`));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4 border-stroke-subtle">
      <form ref={formRef} className="space-y-4" noValidate onSubmit={submit}>
        <Input
          label={t('dash-consumer:account.name')}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errorFor('full_name')}
        />
        <Input
          label={t('dash-consumer:account.phone')}
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errorFor('phone')}
        />
        {saved.email && (
          <div>
            <p className="text-sm font-medium text-content-primary">
              {t('dash-consumer:account.email')}
            </p>
            <p className="text-base text-content-primary break-words">{saved.email}</p>
            <p className="text-sm text-content-secondary">{t('dash-consumer:account.emailNote')}</p>
          </div>
        )}
        <SelectField
          label={t('dash-consumer:account.district')}
          value={district}
          onChange={setDistrict}
          options={[
            { value: '', label: t('dash-consumer:account.noDistrict') },
            ...districtOptions(isBangla).map((d) => ({ value: String(d.id), label: d.name })),
          ]}
        />
        <PhotoField
          label={t('dash-consumer:account.photo')}
          photos={photos}
          max={1}
          onChange={setPhotos}
        />
        {invalid.includes('avatar_url') && (
          <p className="text-base text-danger">{errorFor('avatar_url')}</p>
        )}
        <CheckField label={t('dash-consumer:account.sms')} checked={sms} onChange={setSms} />
        {problem && (
          <p role="alert" className="text-base text-danger">
            {problem}
          </p>
        )}
        <Button type="submit" disabled={saving}>
          {t(`dash-consumer:account.${saving ? 'saving' : 'save'}`)}
        </Button>
      </form>
    </Card>
  );
}
