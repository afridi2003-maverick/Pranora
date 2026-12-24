import React from 'react';
import { Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../theme/ThemeProvider';
import { AppCard, AppScreen } from '../components/ui';

export default function TermsScreen() {
  const { t } = useLocale();
  const { colors, spacing } = useTheme();

  const sections = [
    'platform',
    'disclaimer',
    'rescue',
    'prohibited',
    'liability',
    'governing',
  ] as const;

  return (
    <AppScreen edges={['bottom', 'left', 'right']}>
      <AppCard style={{ gap: spacing.md }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 12, color: colors.textMuted }}>
            {t('legal:terms.lastUpdated')}
          </Text>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 21 }}>
            {t('legal:terms.intro')}
          </Text>
        </View>

        <View style={{ gap: spacing.md }}>
          {sections.map((section) => (
            <View
              key={section}
              style={{
                backgroundColor: colors.elevated,
                borderRadius: 12,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: colors.border,
                gap: 4,
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                {t(`legal:terms.sections.${section}.title` as never)}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textMuted, lineHeight: 19 }}>
                {t(`legal:terms.sections.${section}.content` as never)}
              </Text>
            </View>
          ))}
        </View>
      </AppCard>
    </AppScreen>
  );
}
