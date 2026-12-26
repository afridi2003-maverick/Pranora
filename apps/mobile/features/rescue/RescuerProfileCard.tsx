import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';
import type { RescuerProfileRow, UpsertRescuerProfileParams } from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { AppButton, AppCard } from '../../components/ui';
import { getCurrentPlace, type Place } from '../../lib/location';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';

const RADIUS_KM = [3, 5, 10, 15, 25, 50];
const SPECIES: SpeciesType[] = ['dog', 'cat', 'bird', 'rabbit', 'cow', 'goat', 'poultry', 'other'];

interface RescuerProfileCardProps {
  profile: RescuerProfileRow | null;
  onSave: (change: Omit<UpsertRescuerProfileParams, 'userId'>) => Promise<{ error?: string }>;
}

/** When, where and for which animals this rescuer can be offered cases. */
export function RescuerProfileCard({ profile, onSave }: RescuerProfileCardProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const text = (key: string) => t(`dash-work:rescuer.availability.${key}`);
  const [isAvailable, setIsAvailable] = useState(profile?.is_available ?? false);
  const [radiusKm, setRadiusKm] = useState(Number(profile?.radius_km ?? 5));
  const [species, setSpecies] = useState<SpeciesType[]>((profile?.species as SpeciesType[]) ?? ['dog', 'cat']);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean }>();
  // The exact starting place is only ever sent, never shown
  const hasPlace = Boolean(profile?.base_location);

  const save = async (place?: Place) => {
    if (species.length === 0) return setMessage({ text: text('needSpecies'), isError: true });
    // Offers are matched by distance, so without a place this rescuer is never found
    if (isAvailable && !place && !hasPlace) return setMessage({ text: text('needPlace'), isError: true });
    setIsSaving(true);
    const { error } = await onSave({ isAvailable, radiusKm, species, ...place });
    setIsSaving(false);
    setMessage({ text: error ?? text(place ? 'placeSaved' : 'saved'), isError: Boolean(error) });
  };

  const savePlace = async () => {
    setIsSaving(true);
    const place = await getCurrentPlace();
    setIsSaving(false);
    if (place) await save(place);
    else setMessage({ text: text('noPlace'), isError: true });
  };

  const label = { ...typography.body, fontWeight: '700' as const, color: colors.text };
  const note = { ...typography.body, color: colors.textMuted };
  const chips = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm };

  return (
    <AppCard>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
          <Text style={{ ...label, flex: 1 }}>{text('available')}</Text>
          <Switch
            value={isAvailable}
            onValueChange={setIsAvailable}
            accessibilityLabel={text('available')}
            trackColor={{ true: colors.accent, false: colors.borderStrong }}
          />
        </View>

        <Text style={label}>{text('radius')}</Text>
        <View style={chips}>
          {[...new Set([...RADIUS_KM, radiusKm])]
            .sort((a, b) => a - b)
            .map((km) => (
              <ChoiceChip
                key={km}
                label={t('dash-work:rescuer.availability.km', { count: formatNumber(km, locale) })}
                isSelected={km === radiusKm}
                onPress={() => setRadiusKm(km)}
              />
            ))}
        </View>

        <Text style={label}>{text('species')}</Text>
        <View style={chips}>
          {SPECIES.map((id) => (
            <ChoiceChip
              key={id}
              label={t(`pets:species.${id}`)}
              isSelected={species.includes(id)}
              onPress={() => setSpecies((all) => (all.includes(id) ? all.filter((s) => s !== id) : [...all, id]))}
            />
          ))}
        </View>

        <Text style={note}>{text(hasPlace ? 'placeSet' : 'placeMissing')}</Text>
        <AppButton title={text('useMyPlace')} variant="outline" disabled={isSaving} onPress={savePlace} />
        {message && (
          <Text
            accessibilityRole="alert"
            style={{ ...typography.body, color: message.isError ? colors.emergency : colors.accent }}
          >
            {message.text}
          </Text>
        )}
        <AppButton title={t('dash-work:rescuer.save')} loading={isSaving} onPress={() => void save()} />
      </View>
    </AppCard>
  );
}
