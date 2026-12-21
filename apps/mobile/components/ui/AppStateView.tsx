import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppButton } from './AppButton';
import { AppIcon, type AppIconName } from './AppIcon';

interface AppStateViewProps {
  icon?: AppIconName;
  title: string;
  description?: string;
  actionTitle?: string;
  onAction?: () => void;
  tone?: 'empty' | 'error';
}

export function AppStateView({
  icon,
  title,
  description,
  actionTitle,
  onAction,
  tone = 'empty',
}: AppStateViewProps) {
  const { colors, radius, spacing } = useTheme();
  const resolvedIcon = icon ?? (tone === 'error' ? 'warning' : 'paw');
  const tint = tone === 'error' ? colors.emergency : colors.accent;
  const softBg = tone === 'error' ? colors.emergencySoft : colors.accentSoft;

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.xl,
        alignItems: 'center',
        gap: spacing.md,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: softBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={resolvedIcon} size={26} color={tint} />
      </View>

      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
        {title}
      </Text>

      {description ? (
        <Text
          style={{
            fontSize: 13.5,
            color: colors.textMuted,
            textAlign: 'center',
            lineHeight: 20,
          }}
        >
          {description}
        </Text>
      ) : null}

      {actionTitle && onAction ? (
        <AppButton title={actionTitle} onPress={onAction} variant="primary" />
      ) : null}
    </View>
  );
}
