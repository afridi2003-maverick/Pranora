import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { getMyVetProfile, saveMyVetProfile, type MyVetProfile } from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { VetProfileInputSchema } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { PhotoField } from '../../components/PhotoField';
import { useLiveData, type LiveState } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { photosToSend } from '../../lib/photos';
import { useTheme } from '../theme/theme';
import { AuthField } from '../auth/AuthForm';
import { Btn, Card, Notice, Page, Row, Txt } from '../payments/kit';

const toText = (value: string | number | null) => (value == null ? '' : String(value));

/** Typed numbers may use Bangla digits. Empty means not given; an unreadable one fails validation. */
const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : null);

/** What pet owners see about this doctor. */
export function DoctorProfileScreen() {
  const { t } = useLocale();
  const { user } = useSession();
  const [profile, state] = useLiveData<MyVetProfile | null>(
    (client) => getMyVetProfile(client, user!.id),
    { empty: null, sample: null }
  );

  return (
    <LoadGate state={state}>
      <Page title={t('dash-work:doctor.profile.title')} subtitle={t('dash-work:doctor.profile.text')}>
        {profile ? (
          <ProfileForm profile={profile} save={state.save} />
        ) : (
          <Card>
            <Txt>{t('dash-work:doctor.profile.none')}</Txt>
          </Card>
        )}
      </Page>
    </LoadGate>
  );
}

function ProfileForm({ profile, save }: { profile: MyVetProfile; save: LiveState['save'] }) {
  const { t } = useLocale();
  const { colors } = useTheme();
  const [values, setValues] = useState({
    full_name_bn: toText(profile.nameBn),
    degrees: toText(profile.degrees),
    specialization: toText(profile.specialization),
    experience_years: toText(profile.experienceYears),
    consultation_fee: toText(profile.consultationFee),
  });
  const [online, setOnline] = useState(profile.onlineConsult);
  const [photos, setPhotos] = useState(profile.photoUrl ? [profile.photoUrl] : []);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const text = (key: string) => t(`dash-work:doctor.profile.${key}`);
  const field = (name: keyof typeof values, label: string, keyboardType?: 'number-pad' | 'decimal-pad') => (
    <AuthField
      label={text(label)}
      value={values[name]}
      keyboardType={keyboardType}
      error={invalid.includes(name) ? text(`errors.${name}`) : undefined}
      onChangeText={(value) => setValues((prev) => ({ ...prev, [name]: value }))}
    />
  );

  const submit = async () => {
    setNotice(null);
    setSaving(true);
    try {
      const result = VetProfileInputSchema.safeParse({
        full_name_bn: values.full_name_bn.trim() || null,
        degrees: values.degrees.trim() || null,
        specialization: values.specialization.trim() || null,
        experience_years: toNumber(values.experience_years),
        consultation_fee: toNumber(values.consultation_fee),
        online_consult: online,
        photo_url: photosToSend(photos)[0] ?? null,
      });
      setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
      if (!result.success) return;
      const { error } = await save((client) => saveMyVetProfile(client, result.data), () => text('failed'));
      setNotice(error ?? text('saved'));
    } catch {
      setNotice(text('errors.photo_url'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card>
        <Row label={text('name')} value={profile.nameBn ?? profile.nameEn} />
        <Row label={text('number')} value={profile.bvcRegNo ?? '—'} />
        <Txt tone="textSecondary">{text('locked')}</Txt>
      </Card>
      <Card>
        {!profile.nameBn && (
          <>
            {field('full_name_bn', 'nameBn')}
            <Txt tone="textSecondary">{text('nameBnHint')}</Txt>
          </>
        )}
        {field('degrees', 'degrees')}
        {field('specialization', 'specialization')}
        {field('experience_years', 'experience', 'number-pad')}
        {field('consultation_fee', 'fee', 'decimal-pad')}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
          <View style={{ flex: 1 }}>
            <Txt bold>{text('online')}</Txt>
          </View>
          <Switch
            accessibilityLabel={text('online')}
            value={online}
            onValueChange={setOnline}
            trackColor={{ true: colors.button }}
          />
        </View>
        <PhotoField
          photos={photos}
          setPhotos={setPhotos}
          onBusy={setPhotoBusy}
          disabled={saving}
          max={1}
          hint={text('photo')}
        />
        <Notice text={notice} />
        <Btn
          label={text(saving ? 'saving' : 'save')}
          disabled={saving || photoBusy}
          onPress={() => void submit()}
        />
      </Card>
    </>
  );
}
