import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { AppIcon, type AppIconName } from '../../components/ui';
import { useOpenEmergency } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { useTheme } from '../../theme/ThemeProvider';

type Tab = 'home' | 'pets' | 'services' | 'account';

// Five labels share the width of a small phone, so they grow less than other text
const LABEL_SCALE = 1.15;

const TABS: { id: Tab; route: string; icon: AppIconName }[] = [
  { id: 'home', route: '/', icon: 'home' },
  { id: 'pets', route: '/pets', icon: 'paw' },
  { id: 'services', route: '/services', icon: 'services' },
  { id: 'account', route: '/me', icon: 'user' },
];

/** The screens each tab leads to. Work screens belong to Home, which is the person's dashboard. */
const PATHS: [Tab, string[]][] = [
  ['pets', ['/pets', '/medical', '/vaccination', '/reminders']],
  [
    'services',
    [
      '/services',
      '/clinics',
      '/map',
      '/book',
      '/shop',
      '/training',
      '/sitting',
      '/online-consult',
      '/adoption',
      '/tips',
    ],
  ],
  [
    'account',
    [
      '/me',
      '/account',
      '/bookings',
      '/notifications',
      '/offline-ai',
      '/onboarding',
      '/calls',
      '/invoices',
    ],
  ],
];

function activeTab(pathname: string): Tab {
  const isUnder = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  return PATHS.find(([, paths]) => paths.some(isUnder))?.[0] ?? 'home';
}

/** The same for every role; Home changes with the role. Visitors have no menu: they sign in first. */
export function BottomBar() {
  const { t } = useLocale();
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname() || '/';
  const router = useRouter();
  const active = activeTab(pathname);
  const { isAuthenticated } = useSession();
  const openEmergency = useOpenEmergency();

  // A tap on a tab by accident would end the call
  if (!isAuthenticated || pathname === '/calls/room') return null;

  const renderTab = ({ id, route, icon }: (typeof TABS)[number]) => {
    const selected = active === id;
    const color = selected ? colors.accent : colors.textMuted;
    return (
      <Pressable
        key={id}
        onPress={() => router.navigate(route as never)}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
      >
        {/* Always a colour: Android squares the corners when one is added later */}
        <View
          style={[styles.mark, { backgroundColor: selected ? colors.accentSoft : 'transparent' }]}
        >
          <AppIcon name={icon} size={22} color={color} />
        </View>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={LABEL_SCALE}
          style={[typography.label, { color, fontWeight: selected ? '700' : '500' }]}
        >
          {t(`dash-core:menu.${id}`)}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {TABS.slice(0, 2).map(renderTab)}
      <Pressable
        onPress={openEmergency}
        accessibilityRole="button"
        accessibilityLabel={t('common:closed.emergency')}
        style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={[styles.sos, { backgroundColor: colors.emergency, borderColor: colors.card }]}>
          <AppIcon name="emergency" size={26} color="#FFFFFF" />
        </View>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={LABEL_SCALE}
          style={[typography.label, { color: colors.dangerText }]}
        >
          {t('dash-core:menu.sos')}
        </Text>
      </Pressable>
      {TABS.slice(2).map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    paddingHorizontal: 6,
    paddingTop: 6,
  },
  tab: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  mark: { paddingHorizontal: 16, paddingVertical: 3, borderRadius: 999 },
  sos: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -28,
  },
});
