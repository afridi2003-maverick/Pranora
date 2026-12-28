import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import type { Tone } from '../../theme/tokens';
import { AppIcon, type AppIconName } from './AppIcon';

/** Rows of one group in a single card, with lines between them. */
export function AppMenuGroup({ children }: { children: React.ReactNode }) {
  const { colors, radius } = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View
      style={{
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: 'hidden',
      }}
    >
      {rows.map((row, index) => (
        <View key={index} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}>
          {row}
        </View>
      ))}
    </View>
  );
}

interface AppMenuRowProps {
  title: string;
  icon: AppIconName;
  tone?: Tone;
  badge?: string;
  /** Shown at the end in place of the arrow. */
  trailing?: React.ReactNode;
  onPress?: () => void;
}

export function AppMenuRow({
  title,
  icon,
  tone = 'green',
  badge,
  trailing,
  onPress,
}: AppMenuRowProps) {
  const { colors, radius, spacing, tones, typography } = useTheme();
  const look = tones[tone];
  const row = (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        flexWrap: trailing ? 'wrap' : 'nowrap',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: radius.md,
          backgroundColor: look.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={icon} size={20} color={look.fg} />
      </View>
      <Text
        style={[typography.body, { flex: 1, minWidth: 90, color: colors.text, fontWeight: '500' }]}
      >
        {title}
      </Text>
      {badge ? (
        <View
          style={{
            borderRadius: radius.pill,
            backgroundColor: colors.emergency,
            paddingHorizontal: 8,
          }}
        >
          <Text style={[typography.label, { color: '#FFFFFF' }]}>{badge}</Text>
        </View>
      ) : null}
      {trailing}
      {onPress && !trailing ? (
        <AppIcon name="chevron-right" size={18} color={colors.textMuted} />
      ) : null}
    </View>
  );
  if (!onPress) return row;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      android_ripple={{ color: colors.accentSoft }}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      {row}
    </Pressable>
  );
}
