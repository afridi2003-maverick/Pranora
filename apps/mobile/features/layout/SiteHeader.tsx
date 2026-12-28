import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SCREEN_TITLES } from './screen-titles';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { useOpenEmergency } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { ArrowLeft, Bell, Menu, Moon, PawPrint, Siren, Sun, X } from '../../lib/icons';
import { BiText } from '../home/BiText';
import { useTheme } from '../theme/theme';

const NAV_LINKS = [
  { route: '/', bn: 'হোম', en: 'Home' },
  { route: '/pets', bn: 'পোষা প্রাণী', en: 'Pets' },
  { route: '/clinics', bn: 'ক্লিনিক', en: 'Clinics' },
  { route: '/services', bn: 'সেবাসমূহ', en: 'Services' },
  { route: '/shop', bn: 'পেট শপ', en: 'Shop' },
  { route: '/adoption', bn: 'দত্তক', en: 'Adoption' },
  { route: '/map?service=shelter', bn: 'শেল্টার', en: 'Shelters' },
  { route: '/rescue/report', bn: 'উদ্ধার', en: 'Rescue' },
  { route: '/assistant', bn: 'AI সহায়ক', en: 'AI Vet' },
];

const VISITOR_LINKS = [
  { route: '/', bn: 'হোম', en: 'Home' },
  { route: '/terms', bn: 'ব্যবহারের শর্তাবলী', en: 'Terms' },
  { route: '/privacy', bn: 'গোপনীয়তা নীতি', en: 'Privacy' },
];

const EXTRA_LINKS = [
  { route: '/account', bn: 'আমার অ্যাকাউন্ট', en: 'My Account' },
  { route: '/bookings', bn: 'আমার বুকিং', en: 'My Bookings' },
  { route: '/reminders', bn: 'রিমাইন্ডার', en: 'Reminders' },
  { route: '/vaccination', bn: 'টিকা ও স্বাস্থ্য', en: 'Vaccines & Health' },
  { route: '/offline-ai', bn: 'অফলাইন AI', en: 'Offline AI' },
  { route: '/onboarding/roles', bn: 'কাজের ভূমিকা', en: 'Work Roles' },
];

/** Work screens, by role. This only keeps the menu short: the database decides who may see the data. */
const ROLE_LINKS: Record<'provider' | 'rescuer' | 'shelter' | 'admin', string[]> = {
  provider: ['provider/dashboard', 'provider/payouts'],
  rescuer: ['rescue/assignments'],
  shelter: ['shelter/dashboard', 'shelter/rescue-queue'],
  admin: [
    'admin/verifications',
    'admin/moderation',
    'admin/rescue-queue',
    'admin/payouts',
    'admin/refunds',
    'admin/audit',
  ],
};

interface SiteHeaderProps {
  /** Page title shown in place of the brand on inner screens. */
  title?: string;
  onBack?: () => void;
  /** Transparent, light-on-photo look at the top of the home screen. */
  overHero?: boolean;
}

/** Same header and menu as the phone layout of the web LanguageHeader. */
export function SiteHeader({ title, onBack, overHero = false }: SiteHeaderProps) {
  const { isBangla } = useLocale();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const openEmergency = useOpenEmergency();

  const text = overHero ? '#FFFFFF' : colors.text;
  const round = overHero
    ? { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.2)' }
    : { backgroundColor: colors.card, borderColor: colors.borderSubtle };

  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + (overHero ? 18 : 8) },
        overHero
          ? styles.headerOverHero
          : { backgroundColor: colors.glass, borderBottomColor: colors.borderSubtle },
      ]}
    >
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={isBangla ? 'পেছনে যান' : 'Go back'}
          style={[styles.round, round]}
        >
          <ArrowLeft size={16} color={text} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={() => router.navigate('/')}
          accessibilityRole="link"
          accessibilityLabel={isBangla ? 'হোম' : 'Home'}
          style={styles.logo}
        >
          <PawPrint size={18} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.8} />
        </TouchableOpacity>
      )}

      <View style={styles.titleSlot}>
        {title ? (
          <Text numberOfLines={1} accessibilityRole="header" style={[styles.title, { color: text }]}>
            {title}
          </Text>
        ) : (
          <BiText style={[styles.title, { color: text }]} bn="প্রাণোরা" en="Pranora" />
        )}
      </View>

      <TouchableOpacity
        onPress={openEmergency}
        accessibilityRole="link"
        activeOpacity={0.85}
        style={styles.sos}
      >
        <Siren size={14} color="#FFFFFF" />
        <BiText style={styles.sosText} bn="জরুরি" en="SOS" />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setMenuOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={isBangla ? 'মেনু খুলুন' : 'Open menu'}
        style={[styles.round, round]}
      >
        <Menu size={16} color={text} />
      </TouchableOpacity>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Drawer top={insets.top + 8} onClose={() => setMenuOpen(false)} />
      </Modal>
    </View>
  );
}

function Drawer({ top, onClose }: { top: number; onClose: () => void }) {
  const { isBangla, toggleLocale } = useLocale();
  const { theme, colors, toggleTheme } = useTheme();
  const { isAuthenticated, profile, user, signOut, roles } = useSession();
  const hasRole = (...names: string[]) => roles.some((r) => r.status === 'verified' && names.includes(r.role));
  const extraLinks = [
    ...EXTRA_LINKS,
    ...[
      ...(hasRole('vet', 'provider') ? ROLE_LINKS.provider : []),
      ...(hasRole('rescuer') ? ROLE_LINKS.rescuer : []),
      ...(hasRole('shelter') ? ROLE_LINKS.shelter : []),
      ...(hasRole('admin', 'superadmin') ? ROLE_LINKS.admin : []),
    ].map((name) => ({ route: `/${name}`, ...SCREEN_TITLES[name]! })),
  ];
  const pathname = usePathname() || '/';
  const router = useRouter();

  const go = (route: string) => {
    onClose();
    router.navigate(route as never);
  };
  const isActive = (route: string) => (route === '/' ? pathname === '/' : pathname.startsWith(route));
  const chip = { backgroundColor: colors.elevated, borderColor: colors.borderSubtle };
  const divider = { borderTopColor: colors.borderSubtle };
  const ThemeIcon = theme === 'dark' ? Sun : Moon;

  return (
    <View style={styles.modal}>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        onPress={onClose}
        accessibilityLabel={isBangla ? 'মেনু বন্ধ করুন' : 'Close menu'}
      />
      <ScrollView
        style={[styles.drawer, { marginTop: top, backgroundColor: colors.card, borderColor: colors.borderMedium }]}
        contentContainerStyle={styles.drawerContent}
      >
        <View style={styles.drawerTop}>
          <View style={styles.titleSlot}>
            {isAuthenticated ? (
              <Text numberOfLines={1} style={[styles.account, { color: colors.text }]}>
                {profile?.full_name || user?.phone || (isBangla ? 'অ্যাকাউন্ট' : 'Account')}
              </Text>
            ) : (
              <BiText style={[styles.account, { color: colors.text }]} bn="মেনু" en="Menu" />
            )}
          </View>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={isBangla ? 'মেনু বন্ধ করুন' : 'Close menu'}
            style={[styles.round, chip]}
          >
            <X size={16} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.grid}>
          {(isAuthenticated ? NAV_LINKS : VISITOR_LINKS).map((item) => {
            const active = isActive(item.route);
            return (
              <TouchableOpacity
                key={item.route}
                onPress={() => go(item.route)}
                accessibilityRole="link"
                style={[
                  styles.navLink,
                  active
                    ? { backgroundColor: colors.button, borderColor: 'transparent' }
                    : { borderColor: colors.borderSubtle },
                ]}
              >
                <BiText
                  style={[styles.navText, { color: active ? colors.buttonText : colors.text }]}
                  bn={item.bn}
                  en={item.en}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {isAuthenticated && (
          <View style={[styles.grid, styles.divided, divider]}>
            {extraLinks.map((item) => (
              <TouchableOpacity
                key={item.route}
                onPress={() => go(item.route)}
                accessibilityRole="link"
                style={styles.extraLink}
              >
                <BiText style={[styles.extraText, { color: colors.textSecondary }]} bn={item.bn} en={item.en} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={[styles.controls, styles.divided, divider]}>
          <View style={styles.controlGroup}>
            <TouchableOpacity onPress={() => void toggleLocale()} accessibilityRole="button" style={[styles.pill, chip]}>
              <BiText style={[styles.pillText, { color: colors.text }]} bn="English" en="বাংলা" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={toggleTheme}
              accessibilityRole="button"
              accessibilityLabel={isBangla ? 'থিম পরিবর্তন করুন' : 'Toggle theme'}
              style={[styles.smallRound, chip]}
            >
              <ThemeIcon size={16} color={colors.text} />
            </TouchableOpacity>
            {isAuthenticated && (
              <TouchableOpacity
                onPress={() => go('/notifications')}
                accessibilityRole="link"
                accessibilityLabel={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                style={[styles.smallRound, chip]}
              >
                <Bell size={16} color={colors.text} />
              </TouchableOpacity>
            )}
          </View>

          {isAuthenticated ? (
            <TouchableOpacity
              onPress={() => {
                go('/');
                void signOut();
              }}
              accessibilityRole="button"
              style={[styles.pill, { borderColor: colors.borderMedium }]}
            >
              <BiText style={[styles.pillText, { color: colors.text }]} bn="লগআউট" en="Sign Out" />
            </TouchableOpacity>
          ) : (
            <View style={styles.controlGroup}>
              <TouchableOpacity
                onPress={() => go('/signup')}
                accessibilityRole="link"
                style={[styles.pill, { borderColor: colors.borderMedium }]}
              >
                <BiText style={[styles.pillText, { color: colors.text }]} bn="সাইন আপ" en="Sign Up" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => go('/login')}
                accessibilityRole="link"
                style={[styles.pill, { backgroundColor: colors.button, borderColor: 'transparent' }]}
              >
                <BiText style={[styles.pillText, { color: colors.buttonText }]} bn="লগইন" en="Sign In" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  headerOverHero: { paddingHorizontal: 28, backgroundColor: 'transparent', borderBottomColor: 'transparent' },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2F6B45',
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleSlot: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  title: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  sos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#D13B32',
  },
  sosText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '600' },

  modal: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.5)' },
  drawer: { flexGrow: 0, marginHorizontal: 12, marginBottom: 24, borderRadius: 20, borderWidth: 1 },
  drawerContent: { padding: 16, gap: 14 },
  drawerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  account: { fontSize: 15, lineHeight: 24, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  divided: { borderTopWidth: 1, paddingTop: 12 },
  navLink: { width: '48.5%', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  navText: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
  extraLink: { width: '48.5%', paddingHorizontal: 12, paddingVertical: 8 },
  extraText: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  controlGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  pillText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  smallRound: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
