import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LucideIcon } from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';

interface CallButtonProps {
  Icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** 'on' marks something that differs from the start, such as a muted microphone. */
  tone?: 'plain' | 'on' | 'leave';
}

/** A round button with its name below, for the bottom of a call. */
export function CallButton({ Icon, label, onPress, tone = 'plain' }: CallButtonProps) {
  const { colors } = useTheme();
  const look = {
    plain: { bg: colors.elevated, icon: colors.text },
    on: { bg: colors.accent, icon: colors.accentText },
    leave: { bg: colors.emergency, icon: '#FFFFFF' },
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 84, alignItems: 'center', gap: 6, opacity: pressed ? 0.75 : 1 })}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: look.bg,
          borderWidth: tone === 'plain' ? 1 : 0,
          borderColor: colors.borderStrong,
        }}
      >
        <Icon size={24} color={look.icon} />
      </View>
      <Text style={{ fontSize: 12, lineHeight: 17, textAlign: 'center', color: colors.textMuted }}>{label}</Text>
    </Pressable>
  );
}
