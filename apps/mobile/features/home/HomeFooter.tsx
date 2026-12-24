import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSession } from '../../hooks/useSession';
import { Mail, MapPin, PawPrint, Phone, type LucideIcon } from '../../lib/icons';
import { useTheme } from '../theme/theme';
import { BiText } from './BiText';
import { Pill } from './Pill';

const EMAIL = 'support@pranora.com.bd';

const COLUMNS = [
  {
    bn: 'কোম্পানি',
    en: 'Company',
    links: [
      { route: '/', bn: 'হোম', en: 'Home' },
      { route: '/services', bn: 'সেবাসমূহ', en: 'Services' },
      { route: '/adoption', bn: 'দত্তক পোর্টাল', en: 'Adoption' },
      { route: '/rescue/report', bn: 'উদ্ধার রিপোর্ট', en: 'Rescue Report' },
    ],
  },
  {
    bn: 'সেবা',
    en: 'Services',
    links: [
      { route: '/clinics', bn: 'ভেট ক্লিনিক', en: 'Vet Clinics' },
      { route: '/assistant', bn: 'AI ভেট সহায়ক', en: 'AI Vet Assistant' },
      { route: '/vaccination', bn: 'টিকা ও চিকিৎসা', en: 'Vaccines & Health' },
      { route: '/shop', bn: 'পেট শপ', en: 'Pet Shop' },
    ],
  },
  {
    bn: 'রিসোর্স',
    en: 'Resources',
    links: [
      { route: '/pets', bn: 'আমার পোষা প্রাণী', en: 'My Pets' },
      { route: '/tips', bn: 'যত্ন ও পরামর্শ', en: 'Care Tips' },
      { route: '/emergency', bn: 'জরুরি সেবা', en: 'Emergency SOS' },
      { route: '/notifications', bn: 'নোটিফিকেশন', en: 'Notifications' },
    ],
  },
];

/** Same as the web Footer. */
export function HomeFooter({ navigate }: { navigate: (route: string) => void }) {
  const { colors } = useTheme();
  const { isAuthenticated } = useSession();
  const divider = { borderTopWidth: 1, borderTopColor: colors.borderSubtle };

  const contactLabel = (Icon: LucideIcon, bn: string, en: string) => (
    <View style={styles.contactLabel}>
      <Icon size={14} color={colors.accent} />
      <BiText style={[styles.small, { color: colors.textSecondary }]} bn={bn} en={en} />
    </View>
  );

  return (
    <View style={[styles.footer, divider]}>
      <LinearGradient
        colors={['rgba(111,175,122,0)', 'rgba(111,175,122,0.12)', 'rgba(111,175,122,0)']}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={styles.block}>
        <BiText
          block
          style={[styles.title, { color: colors.text }]}
          bn="প্রতিটি প্রাণের যত্নে, একসাথে"
          en="Caring for every life, together"
        />
        <View style={styles.actions}>
          <Pill
            arrow
            bn={isAuthenticated ? 'আমার পোষা প্রাণী' : 'লগইন করুন'}
            en={isAuthenticated ? 'My Pets' : 'Sign In'}
            color={colors.buttonText}
            onPress={() => navigate(isAuthenticated ? '/pets' : '/login')}
            style={{ backgroundColor: colors.button }}
          />
          <Pill
            bn="জরুরি সহায়তা"
            en="Emergency Help"
            color={colors.dangerText}
            onPress={() => navigate('/emergency')}
            style={{ backgroundColor: colors.dangerSoft, borderColor: 'rgba(209,59,50,0.4)' }}
          />
        </View>
      </View>

      <View style={styles.block}>
        <View style={styles.contact}>
          {contactLabel(MapPin, 'অবস্থান', 'Location')}
          <BiText style={[styles.body, { color: colors.text }]} bn="ঢাকা, বাংলাদেশ" en="Dhaka, Bangladesh" />
        </View>
        <View style={styles.contact}>
          {contactLabel(Phone, 'হেল্পলাইন', 'Helpline')}
          <Text style={[styles.body, { color: colors.text }]}>+880 9612-PRANORA</Text>
        </View>
        <View style={styles.contact}>
          {contactLabel(Mail, 'ইমেইল', 'Email')}
          <Text
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`mailto:${EMAIL}`).catch(() => undefined)}
            style={[styles.body, { color: colors.text }]}
          >
            {EMAIL}
          </Text>
        </View>
      </View>

      <View style={[styles.columns, divider]}>
        {COLUMNS.map((column) => (
          <View key={column.en} style={styles.column}>
            <BiText style={[styles.columnTitle, { color: colors.textSecondary }]} bn={column.bn} en={column.en} />
            {column.links.map((link) => (
              <TouchableOpacity key={link.route} onPress={() => navigate(link.route)} accessibilityRole="link">
                <BiText style={[styles.link, { color: colors.textSecondary }]} bn={link.bn} en={link.en} />
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      <View style={styles.wordmark} aria-hidden importantForAccessibility="no-hide-descendants">
        <PawPrint size={40} color={colors.text} strokeWidth={1.6} />
        <BiText style={[styles.wordmarkText, { color: colors.text }]} bn="প্রাণোরা" en="Pranora" />
      </View>

      <View style={[styles.legal, divider]}>
        <View style={styles.row}>
          <Text style={[styles.small, { color: colors.textSecondary }]}>© 2026 Pranora. </Text>
          <BiText style={[styles.small, { color: colors.textSecondary }]} bn="সর্বস্বত্ব সংরক্ষিত।" en="All rights reserved." />
        </View>
        <View style={[styles.row, styles.legalLinks]}>
          <TouchableOpacity onPress={() => navigate('/terms')} accessibilityRole="link" hitSlop={8}>
            <BiText style={[styles.small, { color: colors.textSecondary }]} bn="ব্যবহারের শর্তাবলী" en="Terms" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigate('/privacy')} accessibilityRole="link" hitSlop={8}>
            <BiText style={[styles.small, { color: colors.textSecondary }]} bn="গোপনীয়তা নীতি" en="Privacy" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { marginTop: 128, paddingHorizontal: 16, paddingTop: 64, paddingBottom: 40, gap: 40 },
  block: { gap: 24 },
  title: { fontSize: 28, lineHeight: 37, fontWeight: '500' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  contact: { gap: 6, alignItems: 'flex-start' },
  contactLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  small: { fontSize: 12, lineHeight: 18 },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
  columns: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 32, paddingTop: 40 },
  column: { width: '50%', gap: 10, alignItems: 'flex-start' },
  columnTitle: { fontSize: 12, lineHeight: 18, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  link: { fontSize: 14, lineHeight: 22 },
  wordmark: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, opacity: 0.06 },
  wordmarkText: { fontSize: 56, lineHeight: 80, fontWeight: '700' },
  legal: { paddingTop: 24, gap: 12, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  legalLinks: { gap: 20 },
});
