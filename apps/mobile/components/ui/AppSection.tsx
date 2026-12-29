import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface AppSectionProps {
  title: string;
  actionTitle?: string;
  onAction?: () => void;
  children: React.ReactNode;
}

/** A titled part of a screen, with an optional link such as "See all". */
export function AppSection({ title, actionTitle, onAction, children }: AppSectionProps) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.h3, { flex: 1, color: colors.text }]}>
          {title}
        </Text>
        {actionTitle && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="link"
            accessibilityLabel={`${actionTitle}: ${title}`}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text style={[typography.body, { color: colors.accent, fontWeight: '600' }]}>
              {actionTitle}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}
