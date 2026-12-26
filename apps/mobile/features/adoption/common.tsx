import React from 'react';
import { Image, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import {
  DISTRICTS,
  getDistrictsByDivision,
  getDivisions,
  type AdoptionListingRow,
} from '@pranora/api';
import { formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import type { HomeType } from '@pranora/types';
import { AppIcon } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ScrollView, Text, TouchableOpacity } from '../theme/primitives';

/** Ids come from links, and the database refuses anything that is not a uuid. */
export const isRecordId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export const HOME_TYPES: HomeType[] = ['own_flat', 'rented_flat', 'own_house', 'rented_house', 'other'];

/** The words for a listing. Applicants may keep an application whose listing they can no longer read. */
export function useListingText() {
  const { t, locale, isBangla } = useLocale();
  return {
    title: (listing: Pick<Partial<AdoptionListingRow>, 'title_bn' | 'title_en'>) =>
      pickLocale(listing as Record<string, unknown>, 'title', locale) || t('adoption:listing.untitled'),
    district: (id?: number | null) => {
      const district = DISTRICTS.find((d) => d.id === id);
      if (!district) return t('adoption:listing.noDistrict');
      return isBangla ? district.nameBn : district.nameEn;
    },
    species: (species?: string | null) => t(`pets:species.${species ?? 'other'}`),
    gender: (gender?: string | null) => t(`pets:gender.${gender ?? 'unknown'}`),
    home: (type: string) => t(`adoption:application.homeType.${type}`),
    age: (months?: number | null) => {
      if (months === null || months === undefined) return t('adoption:age.unknown');
      const years = Math.floor(months / 12);
      const params = { years: formatNumber(years, locale), months: formatNumber(months % 12, locale) };
      if (!years) return t('adoption:age.months', params);
      return t(months % 12 ? 'adoption:age.both' : 'adoption:age.years', params);
    },
  };
}

/** The first photo of the animal, or a paw when it has none. */
export function ListingPhoto({ photos, style }: { photos?: string[] | null; style: StyleProp<ImageStyle> }) {
  const { colors } = useTheme();
  const uri = photos?.[0];
  if (uri) return <Image source={{ uri }} style={style} resizeMode="cover" />;
  return (
    <View
      style={[
        style as StyleProp<ViewStyle>,
        { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
      ]}
    >
      <AppIcon name="paw" size={32} color={colors.accent} />
    </View>
  );
}

interface PlaceChipsProps {
  items: { id: number; nameBn: string; nameEn: string }[];
  selected?: number | null;
  onSelect: (id: number) => void;
}

function PlaceChips({ items, selected, onSelect }: PlaceChipsProps) {
  const { isBangla } = useLocale();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row py-1">
      {items.map((item) => (
        <TouchableOpacity
          key={item.id}
          onPress={() => onSelect(item.id)}
          accessibilityRole="radio"
          accessibilityState={{ checked: item.id === selected }}
          style={{ minHeight: 48, justifyContent: 'center', marginRight: 8 }}
          className={`px-3 rounded-lg border ${
            item.id === selected ? 'bg-green-700 border-green-700' : 'bg-gray-100 border-gray-200'
          }`}
        >
          <Text className={`text-xs ${item.id === selected ? 'text-white font-bold' : 'text-gray-700 font-medium'}`}>
            {isBangla ? item.nameBn : item.nameEn}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

interface DistrictPickerProps {
  value: number | null;
  onChange: (districtId: number | null) => void;
  /** Label of the choice for every district. Left out when one must be chosen. */
  anyLabel?: string;
}

/** Division first, then its districts. */
export function DistrictPicker({ value, onChange, anyLabel }: DistrictPickerProps) {
  const chosen = DISTRICTS.find((d) => d.id === value);
  const [opened, setOpened] = React.useState<number | null>(null);
  const divisionId = opened ?? chosen?.divisionId ?? null;
  const any = anyLabel ? [{ id: 0, nameBn: anyLabel, nameEn: anyLabel }] : [];

  return (
    <View>
      <PlaceChips
        items={[...any, ...getDivisions()]}
        selected={divisionId ?? 0}
        onSelect={(id) => {
          setOpened(id || null);
          // A filter must match what is highlighted; a form waits for the person to choose
          onChange(anyLabel && id ? (getDistrictsByDivision(id)[0]?.id ?? null) : null);
        }}
      />
      {divisionId !== null && (
        <PlaceChips items={getDistrictsByDivision(divisionId)} selected={value} onSelect={onChange} />
      )}
    </View>
  );
}
