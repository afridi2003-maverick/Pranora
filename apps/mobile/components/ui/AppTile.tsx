import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import type { Tone } from '../../theme/tokens';
import { AppIcon, type AppIconName } from './AppIcon';

export interface AppTileItem {
  key: string;
  title: string;
  icon: AppIconName;
  /** The colour of the group this belongs to. */
  tone?: Tone;
  /** A short number or word, such as how many are waiting. */
  badge?: string;
  onPress: () => void;
}

const GAP = 10;
const MIN_TILE = 100;
const MAX_COLUMNS = 6;

/** Options as picture tiles: three across on most phones, two on small ones or with large text. */
export function AppTileGrid({ items, inset = 16 }: { items: AppTileItem[]; inset?: number }) {
  const { width, fontScale } = useWindowDimensions();
  const space = width - inset * 2;
  const fits = Math.floor((space + GAP) / (MIN_TILE * Math.max(1, fontScale) + GAP));
  const columns = Math.min(MAX_COLUMNS, Math.max(2, fits));
  const tileWidth = Math.floor((space - GAP * (columns - 1)) / columns);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {items.map(({ key, ...item }) => (
        <AppTile key={key} {...item} width={tileWidth} />
      ))}
    </View>
  );
}

function AppTile({
  title,
  icon,
  tone = 'green',
  badge,
  onPress,
  width,
}: Omit<AppTileItem, 'key'> & { width: number }) {
  const { colors, radius, tones, typography } = useTheme();
  const look = tones[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      style={({ pressed }) => ({
        width,
        minHeight: 108,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 3,
        paddingVertical: 12,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: 'hidden',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 16,
          backgroundColor: look.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={icon} size={24} color={look.fg} />
      </View>
      <Text
        style={[
          typography.caption,
          { color: colors.text, fontWeight: '600', textAlign: 'center' },
          // A long word such as "Announcements" would break in the middle on a small phone
          title.split(' ').some((word) => word.length > 12) && { fontSize: 12 },
        ]}
      >
        {title}
      </Text>
      {badge ? (
        <View
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            minWidth: 22,
            paddingHorizontal: 6,
            borderRadius: radius.pill,
            backgroundColor: colors.emergency,
          }}
        >
          <Text style={[typography.label, { color: '#FFFFFF', textAlign: 'center' }]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
