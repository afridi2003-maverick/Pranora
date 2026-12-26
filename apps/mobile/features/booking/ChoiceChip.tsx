import React from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface ChoiceChipProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

/** One answer in a list where only one can be chosen. */
export function ChoiceChip({ label, isSelected, onPress }: ChoiceChipProps) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      style={{
        minHeight: 48,
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: isSelected ? colors.accent : colors.borderStrong,
        backgroundColor: isSelected ? colors.accentSoft : colors.card,
      }}
    >
      <Text style={{ ...typography.body, fontWeight: isSelected ? '700' : '400', color: colors.text }}>{label}</Text>
    </Pressable>
  );
}
