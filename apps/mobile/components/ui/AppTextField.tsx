import React, { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface AppTextFieldProps extends TextInputProps {
  label?: string;
  helperText?: string;
  error?: string;
}

export function AppTextField({
  label,
  helperText,
  error,
  style,
  multiline,
  ...rest
}: AppTextFieldProps) {
  const { colors, radius, spacing } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? colors.emergency
    : focused
      ? colors.accent
      : colors.borderStrong;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
          {label}
        </Text>
      ) : null}

      <TextInput
        placeholderTextColor={colors.textDisabled}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          {
            minHeight: multiline ? 96 : 48,
            paddingHorizontal: spacing.md + 2,
            paddingVertical: spacing.md,
            borderRadius: radius.md,
            borderWidth: focused ? 1.5 : 1,
            borderColor,
            backgroundColor: colors.elevated,
            color: colors.text,
            fontSize: 15,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          style,
        ]}
        {...rest}
      />

      {error ? (
        <Text style={{ fontSize: 12, color: colors.emergency, fontWeight: '500' }}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={{ fontSize: 12, color: colors.textMuted }}>{helperText}</Text>
      ) : null}
    </View>
  );
}
