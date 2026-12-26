import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { AdopterPreferenceSchema, type AdopterPreference } from '@pranora/validation';
import { AppBottomSheet, AppButton } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { DistrictPicker, HOME_TYPES } from './common';

const SPECIES = ['any', 'dog', 'cat', 'bird', 'rabbit', 'other'] as const;
const GENDERS = ['any', 'male', 'female'] as const;
const AGES = ['any', 'baby', 'young', 'adult', 'senior'] as const;

interface MatchPreferencesSheetProps {
  visible: boolean;
  preferences: AdopterPreference | null;
  onClose: () => void;
  onSave: (preferences: AdopterPreference) => Promise<{ error?: string }>;
}

/** What the person is looking for, used to sort the animals. */
export function MatchPreferencesSheet({ visible, preferences, onClose, onSave }: MatchPreferencesSheetProps) {
  const { t } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [form, setForm] = useState<AdopterPreference>(AdopterPreferenceSchema.parse({}));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setForm(preferences ?? AdopterPreferenceSchema.parse({}));
    setError(null);
    // Only when it opens, so a reload does not undo what is being chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const change = (part: Partial<AdopterPreference>) => setForm((prev) => ({ ...prev, ...part }));

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    const result = await onSave(form);
    setIsSaving(false);
    if (result.error) setError(result.error);
    else onClose();
  };

  const label = (text: string) => <Text style={{ ...typography.label, color: colors.text }}>{text}</Text>;
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } as const;
  const toggle = (text: string, key: 'wants_vaccinated' | 'wants_neutered' | 'has_other_pets') => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
      <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>{text}</Text>
      <Switch
        value={form[key]}
        onValueChange={(value) => change({ [key]: value })}
        accessibilityLabel={text}
      />
    </View>
  );

  return (
    <AppBottomSheet visible={visible} onClose={onClose} title={t('adoption:matches.set')}>
      <View style={{ gap: spacing.md }}>
        {label(t('pets:fields.species'))}
        <View style={row}>
          {SPECIES.map((s) => (
            <ChoiceChip
              key={s}
              label={t(s === 'any' ? 'adoption:matches.any' : `pets:species.${s}`)}
              isSelected={form.species === s}
              onPress={() => change({ species: s })}
            />
          ))}
        </View>
        {label(t('pets:fields.gender'))}
        <View style={row}>
          {GENDERS.map((g) => (
            <ChoiceChip
              key={g}
              label={t(g === 'any' ? 'adoption:matches.any' : `pets:gender.${g}`)}
              isSelected={form.preferred_gender === g}
              onPress={() => change({ preferred_gender: g })}
            />
          ))}
        </View>
        {label(t('pets:age.label'))}
        <View style={row}>
          {AGES.map((a) => (
            <ChoiceChip
              key={a}
              label={t(a === 'any' ? 'adoption:matches.any' : `adoption:matches.age.${a}`)}
              isSelected={form.age_group === a}
              onPress={() => change({ age_group: a })}
            />
          ))}
        </View>
        {label(t('adoption:listing.fields.district'))}
        <DistrictPicker
          value={form.district_id ?? null}
          onChange={(district_id) => change({ district_id })}
          anyLabel={t('adoption:browse.anyDistrict')}
        />
        {label(t('adoption:application.fields.homeType'))}
        <View style={row}>
          {HOME_TYPES.map((h) => (
            <ChoiceChip
              key={h}
              label={t(`adoption:application.homeType.${h}`)}
              isSelected={form.home_type === h}
              onPress={() => change({ home_type: h })}
            />
          ))}
        </View>
        {toggle(t('adoption:matches.vaccinated'), 'wants_vaccinated')}
        {toggle(t('adoption:matches.neutered'), 'wants_neutered')}
        {toggle(t('adoption:application.fields.otherPets'), 'has_other_pets')}
        {error && <Text style={{ ...typography.body, color: colors.emergency }}>{error}</Text>}
        <AppButton title={t('common:actions.save')} onPress={() => void handleSave()} loading={isSaving} />
      </View>
    </AppBottomSheet>
  );
}
