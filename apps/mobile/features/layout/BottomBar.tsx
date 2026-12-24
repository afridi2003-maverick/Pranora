import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { useOpenHomeSection } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { BiText } from '../home/BiText';
import { useTheme } from '../theme/theme';

const TABS = [
  { id: 'home', route: '/', icon: '🏠', bn: 'হোম', en: 'Home' },
  { id: 'pets', route: '/pets', icon: '🐾', bn: 'প্রাণী', en: 'Pets' },
  { id: 'clinics', route: '/clinics', icon: '🏥', bn: 'ক্লিনিক', en: 'Clinics' },
  { id: 'services', route: '/services', icon: '✨', bn: 'সেবা', en: 'Services' },
];

const VISITOR_TABS = [
  TABS[0]!,
  { id: 'info', route: '', icon: '✨', bn: 'সেবা', en: 'Services' },
  { id: 'login', route: '/login', icon: '🔑', bn: 'লগইন', en: 'Sign In' },
  { id: 'signup', route: '/signup', icon: '📝', bn: 'সাইন আপ', en: 'Sign Up' },
];

const SERVICE_PATHS = ['/services', '/bookings', '/shop', '/training', '/sitting', '/online-consult', '/pet-taxi'];

function activeTab(pathname: string) {
  if (pathname === '/login' || pathname === '/signup') return pathname.slice(1);
  if (pathname.startsWith('/pets')) return 'pets';
  if (pathname.startsWith('/clinics') || pathname.startsWith('/map')) return 'clinics';
  if (SERVICE_PATHS.some((path) => pathname.startsWith(path))) return 'services';
  return 'home';
}

/** Same as the web BottomNav. */
export function BottomBar() {
  const { isBangla } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname() || '/';
  const router = useRouter();
  const active = activeTab(pathname);
  const { isAuthenticated } = useSession();
  const openHomeSection = useOpenHomeSection();
  const tabs = isAuthenticated ? TABS : VISITOR_TABS;

  const renderTab = (tab: (typeof TABS)[number]) => (
    <TouchableOpacity
      key={tab.id}
      onPress={() => (tab.id === 'info' ? openHomeSection('services') : router.navigate(tab.route as never))}
      accessibilityRole="tab"
      accessibilityState={{ selected: active === tab.id }}
      style={styles.tab}
      activeOpacity={0.75}
    >
      <Text style={styles.icon}>{tab.icon}</Text>
      <BiText
        style={[
          styles.label,
          { color: active === tab.id ? colors.accent : colors.textSecondary },
          active === tab.id && styles.labelActive,
        ]}
        bn={tab.bn}
        en={tab.en}
      />
    </TouchableOpacity>
  );

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.card, borderTopColor: colors.borderSubtle, paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {tabs.slice(0, 2).map(renderTab)}
      <TouchableOpacity
        onPress={() => (isAuthenticated ? router.push('/emergency' as never) : openHomeSection('emergency'))}
        accessibilityRole="button"
        accessibilityLabel={isBangla ? 'জরুরি সেবা' : 'Emergency Help'}
        style={[styles.fab, { borderColor: colors.bg }]}
        activeOpacity={0.85}
      >
        <Text style={styles.fabIcon}>🚨</Text>
      </TouchableOpacity>
      {tabs.slice(2).map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 8 },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
  icon: { fontSize: 18, lineHeight: 24 },
  label: { fontSize: 11, lineHeight: 17, textAlign: 'center' },
  labelActive: { fontWeight: '600' },
  fab: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 4,
    backgroundColor: '#2F6B45',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -40,
    marginHorizontal: 6,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
  },
  fabIcon: { fontSize: 20, lineHeight: 28 },
});
