import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppIcon, type AppIconName } from './AppIcon';

interface AppListTileProps {
  title: string;
  subtitle?: string;
  icon?: AppIconName;
  iconColor?: string;
  iconBg?: string;
  badge?: string;
  badgeTone?: 'accent' | 'danger' | 'neutral';
  trailing?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
}

export function AppListTile({
  title,
  subtitle,
  icon,
  iconColor,
  iconBg,
  badge,
  badgeTone = 'accent',
  trailing,
  onPress,
  showChevron = true,
}: AppListTileProps) {
  const { colors, radius, spacing } = useTheme();

  const badgeColors =
    badgeTone === 'danger'
      ? { bg: colors.emergencySoft, text: colors.emergency }
      : badgeTone === 'accent'
        ? { bg: colors.accentSoft, text: colors.accent }
        : { bg: colors.elevated, text: colors.textMuted };

  const content = (
    <View
      style={{
        minHeight: 58,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        backgroundColor: colors.card,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {icon ? (
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radius.md,
            backgroundColor: iconBg ?? colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name={icon} size={20} color={iconColor ?? colors.accent} />
        </View>
      ) : null}

      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ fontSize: 15, lineHeight: 23, fontWeight: '600', color: colors.text }}>{title}</Text>
          {badge ? (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: radius.pill,
                backgroundColor: badgeColors.bg,
              }}
            >
              <Text style={{ fontSize: 12, lineHeight: 18, fontWeight: '700', color: badgeColors.text }}>
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textMuted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {trailing}
      {onPress && showChevron ? (
        <AppIcon name="chevron-right" size={18} color={colors.textMuted} />
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={title}
        android_ripple={{ color: colors.accentSoft }}
        style={({ pressed }) => ({
          opacity: pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}
