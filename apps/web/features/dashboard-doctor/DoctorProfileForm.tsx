'use client';

import React, { useState } from 'react';
import { saveMyVetProfile, type MyVetProfile } from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { VetProfileInputSchema } from '@pranora/validation';
import { useToast } from '../../components/ToastProvider';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSession } from '../../hooks/useSession';
import { demoWork } from '../../lib/demoWork';
import { CheckField } from '../provider/CheckField';
import { PhotoField } from '../provider/PhotoField';

const toText = (value: string | number | null) => (value == null ? '' : String(value));

/** Typed numbers may use Bangla digits. Empty means not given; an unreadable one fails validation. */
const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : null);

export function DoctorProfileForm({
  profile,
  onSaved,
}: {
  profile: MyVetProfile;
  onSaved: () => void;
}) {
  const { t } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [values, setValues] = useState({
    full_name_bn: toText(profile.nameBn),
    degrees: toText(profile.degrees),
    specialization: toText(profile.specialization),
    experience_years: toText(profile.experienceYears),
    consultation_fee: toText(profile.consultationFee),
    online_consult: profile.onlineConsult,
    photos: profile.photoUrl ? [profile.photoUrl] : [],
  });
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const formRef = useFocusFirstError<HTMLFormElement>(invalid);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));
  const errorFor = (field: string) =>
    invalid.has(field) ? t(`dash-work:doctor.profile.errors.${field}`) : undefined;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = VetProfileInputSchema.safeParse({
      full_name_bn: values.full_name_bn.trim() || null,
      degrees: values.degrees.trim() || null,
      specialization: values.specialization.trim() || null,
      experience_years: toNumber(values.experience_years),
      consultation_fee: toNumber(values.consultation_fee),
      online_consult: values.online_consult,
      photo_url: values.photos[0] ?? null,
    });
    setFailed(false);
    if (!result.success) {
      setInvalid(new Set(result.error.issues.map((issue) => String(issue.path[0]))));
      return;
    }
    setInvalid(new Set());
    setSaving(true);
    try {
      const input = result.data;
      if (isLive) {
        await saveMyVetProfile(supabase, input);
      } else {
        Object.assign(demoWork().vetProfile, {
          nameBn: profile.nameBn ?? input.full_name_bn,
          degrees: input.degrees,
          specialization: input.specialization,
          experienceYears: input.experience_years,
          consultationFee: input.consultation_fee,
          onlineConsult: input.online_consult,
          photoUrl: input.photo_url,
        });
      }
      showToast({ type: 'success', message: t('dash-work:doctor.profile.saved') });
      onSaved();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4 border-stroke-subtle">
      <form ref={formRef} className="space-y-4" noValidate onSubmit={submit}>
        <dl className="grid sm:grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-content-secondary">{t('dash-work:doctor.profile.name')}</dt>
            <dd className="text-base font-semibold text-content-primary break-words">
              {profile.nameEn}
              {profile.nameBn && profile.nameBn !== profile.nameEn && ` · ${profile.nameBn}`}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-content-secondary">
              {t('dash-work:doctor.profile.number')}
            </dt>
            <dd className="text-base font-semibold text-content-primary break-words">
              {profile.bvcRegNo ?? '—'}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-content-secondary">{t('dash-work:doctor.profile.locked')}</p>

        {!profile.nameBn && (
          <Input
            label={t('dash-work:doctor.profile.nameBn')}
            helperText={t('dash-work:doctor.profile.nameBnHint')}
            value={values.full_name_bn}
            onChange={(e) => set({ full_name_bn: e.target.value })}
            error={errorFor('full_name_bn')}
          />
        )}
        <Input
          label={t('dash-work:doctor.profile.degrees')}
          value={values.degrees}
          onChange={(e) => set({ degrees: e.target.value })}
          error={errorFor('degrees')}
        />
        <Input
          label={t('dash-work:doctor.profile.specialization')}
          value={values.specialization}
          onChange={(e) => set({ specialization: e.target.value })}
          error={errorFor('specialization')}
        />
        <div className="grid sm:grid-cols-2 gap-4">
          <Input
            label={t('dash-work:doctor.profile.experience')}
            inputMode="numeric"
            value={values.experience_years}
            onChange={(e) => set({ experience_years: e.target.value })}
            error={errorFor('experience_years')}
          />
          <Input
            label={t('dash-work:doctor.profile.fee')}
            inputMode="decimal"
            value={values.consultation_fee}
            onChange={(e) => set({ consultation_fee: e.target.value })}
            error={errorFor('consultation_fee')}
          />
        </div>
        <CheckField
          label={t('dash-work:doctor.profile.online')}
          checked={values.online_consult}
          onChange={(online_consult) => set({ online_consult })}
        />
        <PhotoField
          label={t('dash-work:doctor.profile.photo')}
          photos={values.photos}
          max={1}
          onChange={(photos) => set({ photos })}
        />
        {invalid.has('photo_url') && (
          <p className="text-base text-danger">{errorFor('photo_url')}</p>
        )}
        {failed && (
          <p role="alert" className="text-base text-danger">
            {t('dash-work:doctor.profile.failed')}
          </p>
        )}
        <Button type="submit" disabled={saving}>
          {t(`dash-work:doctor.profile.${saving ? 'saving' : 'save'}`)}
        </Button>
      </form>
    </Card>
  );
}
