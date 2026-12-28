import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export type AppButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  leftIcon,
  fullWidth = false,
  style,
  accessibilityLabel,
}: AppButtonProps) {
  const { colors, radius } = useTheme();

  const bgMap: Record<AppButtonVariant, string> = {
    primary: colors.accent,
    secondary: colors.elevated,
    outline: 'transparent',
    ghost: 'transparent',
    danger: colors.emergency,
  };

  const textMap: Record<AppButtonVariant, string> = {
    primary: colors.accentText,
    secondary: colors.text,
    outline: colors.text,
    ghost: colors.accent,
    danger: '#FFFFFF',
  };

  const borderColor =
    variant === 'outline'
      ? colors.borderStrong
      : variant === 'secondary'
        ? colors.border
        : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderRadius: radius.pill,
          backgroundColor: bgMap[variant],
          borderWidth: borderColor === 'transparent' ? 0 : 1,
          borderColor,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.5 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textMap[variant]} />
      ) : (
        <>
          {leftIcon ? <View>{leftIcon}</View> : null}
          <Text
            style={{
              color: textMap[variant],
              fontSize: 15,
              lineHeight: 23,
              fontWeight: '600',
              textAlign: 'center',
            }}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}
