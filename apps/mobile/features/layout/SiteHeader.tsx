import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatNumber, useLocale } from '@pranora/i18n';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useOpenEmergency } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { ArrowLeft, Bell, Moon, PawPrint, Siren, Sun } from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';

interface SiteHeaderProps {
  /** Page title shown in place of the brand on inner screens. */
  title?: string;
  onBack?: () => void;
}

/**
 * The top of every screen. Signed-in people get the bell; the rest of the menu is the Account tab.
 * Visitors have no bottom bar, so they get emergency help, the language and the theme here.
 */
export function SiteHeader({ title, onBack }: SiteHeaderProps) {
  const { t, locale, isBangla, toggleLocale } = useLocale();
  const { isDark, colors, typography, toggleTheme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useSession();
  const { unread } = useAppStatus();
  const openEmergency = useOpenEmergency();
  const round = [styles.round, { backgroundColor: colors.card, borderColor: colors.border }];
  const ThemeIcon = isDark ? Sun : Moon;
  const { width, fontScale } = useWindowDimensions();
  // Small phones and large text: a short language name leaves room for the title
  const tight = width / fontScale < 360;
  const language = isBangla ? 'English' : 'বাংলা';

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top + 6,
          backgroundColor: colors.glass,
          borderBottomColor: colors.border,
        },
      ]}
    >
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('dash-core:menu.back')}
          style={round}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
      ) : (
        <Pressable
          onPress={() => router.navigate('/')}
          accessibilityRole="link"
          accessibilityLabel={t('dash-core:menu.home')}
          style={styles.logo}
        >
          <PawPrint size={22} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.8} />
        </Pressable>
      )}

      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={1.3}
        accessibilityRole="header"
        style={[typography.h3, { flex: 1, minWidth: 0, color: colors.text }]}
      >
        {title ?? (isBangla ? 'প্রাণোরা' : 'Pranora')}
      </Text>

      {isAuthenticated ? (
        <Pressable
          onPress={() => router.navigate('/notifications' as never)}
          accessibilityRole="link"
          accessibilityLabel={
            unread
              ? t('dash-core:menu.unread', { count: formatNumber(unread, locale) })
              : t('dash-consumer:links.notifications')
          }
          style={round}
        >
          <Bell size={20} color={colors.text} />
          {unread > 0 && (
            <View
              style={[styles.count, { backgroundColor: colors.emergency, borderColor: colors.bg }]}
            >
              <Text style={styles.countText}>
                {unread > 9 ? `${formatNumber(9, locale)}+` : formatNumber(unread, locale)}
              </Text>
            </View>
          )}
        </Pressable>
      ) : (
        <>
          <Pressable
            onPress={openEmergency}
            accessibilityRole="button"
            accessibilityLabel={t('common:closed.emergency')}
            style={[
              styles.round,
              { backgroundColor: colors.emergency, borderColor: 'transparent' },
            ]}
          >
            <Siren size={20} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={() => void toggleLocale()}
            accessibilityRole="button"
            accessibilityLabel={language}
            style={[round, styles.language]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={[typography.caption, { color: colors.text, fontWeight: '600' }]}
            >
              {tight ? (isBangla ? 'EN' : 'বাং') : language}
            </Text>
          </Pressable>
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={t('dash-core:menu.theme')}
            style={round}
          >
            <ThemeIcon size={20} color={colors.text} />
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2F6B45',
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  language: { width: 'auto', minWidth: 44, paddingHorizontal: 12 },
  count: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 11, lineHeight: 16, fontWeight: '700' },
});
