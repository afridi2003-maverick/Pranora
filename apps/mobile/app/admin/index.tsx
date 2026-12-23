import React from 'react';
import { View, Text, TouchableOpacity, SafeAreaView, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { useMobileSession } from '../../lib/session';

export default function MobileAdminHomeScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();
  const { isAuthenticated, isAdmin, user, signOut } = useMobileSession();

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emoji}>🔐</Text>
        <Text style={styles.title}>{isBangla ? 'লগইন প্রয়োজন (401)' : 'Sign In Required'}</Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.replace('/(auth)/login' as never)}
        >
          <Text style={styles.primaryBtnText}>{isBangla ? 'লগইন করুন' : 'Sign In'}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.emoji}>⛔</Text>
        <Text style={styles.errorTitle}>
          {isBangla ? '৪০৩ — অ্যাক্সেস অনুমোদিত নয়' : '403 — Access Denied'}
        </Text>
        <Text style={styles.sub}>
          {isBangla
            ? 'এই সেকশনটি শুধুমাত্র যাচাইকৃত অ্যাডমিনদের জন্য।'
            : 'This Admin Console is restricted to verified administrators.'}
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.replace('/' as never)}
        >
          <Text style={styles.primaryBtnText}>{isBangla ? 'হোমে ফিরুন' : 'Back to Home'}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const sections = [
    {
      route: '/admin/verifications',
      icon: '✅',
      title: isBangla ? 'রোল ও প্রোভাইডার ভেরিফিকেশন' : 'Role & Provider Verifications',
      desc: isBangla ? 'ভেট, শেল্টার ও উদ্ধারকারী অনুমোদন' : 'Approve vets, shelters & rescuers',
    },
    {
      route: '/admin/moderation',
      icon: '🚩',
      title: isBangla ? 'রিপোর্ট ও মডারেশন' : 'Reports & Moderation',
      desc: isBangla ? 'অভিযোগ পর্যালোচনা ও ব্যবস্থা নিন' : 'Review flagged listings & users',
    },
    {
      route: '/admin/rescue-queue',
      icon: '🚨',
      title: isBangla ? 'জরুরি উদ্ধার কিউ' : 'Urgent Rescue Queue',
      desc: isBangla ? 'ক্রিটিক্যাল উদ্ধার রিপোর্ট পরিচালনা' : 'Triage critical rescue cases',
    },
    {
      route: '/admin/audit',
      icon: '📝',
      title: isBangla ? 'অডিট লগ' : 'Audit Logs',
      desc: isBangla ? 'সকল অ্যাডমিন কার্যক্রমের রেকর্ড' : 'Inspect system & admin actions',
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerCard}>
          <Text style={styles.headerBadge}>🛡️ {isBangla ? 'অ্যাডমিন প্যানেল' : 'ADMIN CONSOLE'}</Text>
          <Text style={styles.headerTitle}>{user?.fullName || user?.email}</Text>
          <Text style={styles.headerSub}>{user?.email}</Text>
        </View>

        {sections.map((sec) => (
          <TouchableOpacity
            key={sec.route}
            style={styles.card}
            onPress={() => router.push(sec.route as never)}
            activeOpacity={0.8}
          >
            <Text style={styles.cardIcon}>{sec.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{sec.title}</Text>
              <Text style={styles.cardDesc}>{sec.desc}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => {
            void signOut().then(() => router.replace('/(auth)/login' as never));
          }}
        >
          <Text style={styles.logoutText}>{isBangla ? 'লগআউট করুন' : 'Sign Out'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F8F4' },
  scroll: { padding: 16, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F3F8F4' },
  emoji: { fontSize: 40, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700', color: '#162018', marginBottom: 12 },
  errorTitle: { fontSize: 18, fontWeight: '700', color: '#B91C1C', marginBottom: 6 },
  sub: { fontSize: 13, color: '#4B5563', textAlign: 'center', marginBottom: 16 },
  primaryBtn: { backgroundColor: '#2F7B53', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  headerCard: { backgroundColor: '#2F7B53', padding: 18, borderRadius: 16, marginBottom: 4 },
  headerBadge: { color: '#D1FAE5', fontSize: 11, fontWeight: '800', marginBottom: 4 },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#E5E7EB', fontSize: 12, marginTop: 2 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  cardIcon: { fontSize: 24 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  cardDesc: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  chevron: { fontSize: 22, color: '#9CA3AF' },
  logoutBtn: { marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: '#FEE2E2', alignItems: 'center' },
  logoutText: { color: '#B91C1C', fontWeight: '700', fontSize: 14 },
});
