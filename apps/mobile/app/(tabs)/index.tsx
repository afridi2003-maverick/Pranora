import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { useTheme } from '../../theme/ThemeProvider';
import {
  AppButton,
  AppCard,
  AppIcon,
  AppListTile,
  AppScreen,
  type AppIconName,
} from '../../components/ui';

interface QuickServiceTile {
  id: string;
  route: string;
  icon: AppIconName;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  badgeBn?: string;
  badgeEn?: string;
  badgeTone?: 'accent' | 'danger' | 'neutral';
}

const FEATURED_TILES: QuickServiceTile[] = [
  {
    id: 'ai-vet',
    route: '/assistant',
    icon: 'sparkles',
    titleBn: 'AI ভেট সহায়ক',
    titleEn: 'AI Vet Assistant',
    subtitleBn: 'তাৎক্ষণিক প্রাথমিক পরামর্শ ও ভয়েস চ্যাট',
    subtitleEn: 'Instant primary guidance & voice chat',
    badgeBn: 'নতুন',
    badgeEn: 'New',
    badgeTone: 'accent',
  },
  {
    id: 'rescue-report',
    route: '/rescue/report',
    icon: 'emergency',
    titleBn: 'উদ্ধার রিপোর্ট',
    titleEn: 'Rescue Report',
    subtitleBn: 'আহত বা বিপদগ্রস্ত প্রাণীর তথ্য জানান',
    subtitleEn: 'Report an injured or distressed animal',
    badgeBn: 'জরুরি',
    badgeEn: 'Urgent',
    badgeTone: 'danger',
  },
  {
    id: 'vet-clinic',
    route: '/map',
    icon: 'clinic',
    titleBn: 'কাছের ভেট ক্লিনিক',
    titleEn: 'Nearby Vet Clinics',
    subtitleBn: 'যাচাইকৃত হাসপাতাল, লোকেশন ও বুকিং',
    subtitleEn: 'Verified hospitals, map & appointments',
  },
  {
    id: 'adoption',
    route: '/adoption',
    icon: 'heart',
    titleBn: 'দত্তক পোর্টাল',
    titleEn: 'Adoption Portal',
    subtitleBn: 'যাচাইকৃত উদ্ধারকৃত প্রাণীদের দত্তক নিন',
    subtitleEn: 'Adopt health-checked rescued pets',
  },
];

const QUICK_RECORDS: QuickServiceTile[] = [
  {
    id: 'bookings',
    route: '/bookings',
    icon: 'calendar',
    titleBn: 'আমার বুকিং',
    titleEn: 'My Bookings',
    subtitleBn: 'আসন্ন অ্যাপয়েন্টমেন্ট ও সিরিয়াল',
    subtitleEn: 'Upcoming appointments & queue',
  },
  {
    id: 'vaccination',
    route: '/vaccination',
    icon: 'vaccine',
    titleBn: 'টিকা ও মেডিকেল রেকর্ড',
    titleEn: 'Vaccines & Medical',
    subtitleBn: 'টিকার সময়সূচি, প্রেসক্রিপশন ও ইতিহাস',
    subtitleEn: 'Vaccine schedule, prescriptions & notes',
  },
  {
    id: 'reminders',
    route: '/reminders',
    icon: 'bell',
    titleBn: 'রিমাইন্ডার',
    titleEn: 'Reminders',
    subtitleBn: 'ওষুধ, খাবার ও টিকার অ্যালার্ট',
    subtitleEn: 'Meds, feeding & vaccine alerts',
  },
  {
    id: 'shop',
    route: '/shop',
    icon: 'shop',
    titleBn: 'পেট শপ',
    titleEn: 'Pet Shop',
    subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ অর্ডার করুন',
    subtitleEn: 'Food, medicine & care accessories',
  },
];

export default function MobileHomeScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();
  const { colors, isDark, toggleTheme, spacing, radius } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  }, []);

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      {/* Top Greeting + Native Action Controls */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.md,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.accent }}>
            {isBangla ? 'পেট কেয়ার বাংলাদেশ' : 'PET CARE BANGLADESH'}
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>
            {isBangla ? 'আপনার পোষা প্রাণীর যত্ন' : 'Care for your pets'}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable
            onPress={() => router.push('/notifications' as never)}
            accessibilityRole="button"
            accessibilityLabel={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <AppIcon name="bell" size={19} color={colors.text} />
          </Pressable>

          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <AppIcon name={isDark ? 'sun' : 'moon'} size={19} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Primary Hero Card */}
      <AppCard
        style={{
          backgroundColor: isDark ? '#16261B' : '#1D4932',
          borderColor: 'transparent',
          gap: spacing.md,
        }}
      >
        <View style={{ gap: 6 }}>
          <View
            style={{
              alignSelf: 'flex-start',
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: radius.pill,
              backgroundColor: 'rgba(255,255,255,0.14)',
            }}
          >
            <Text style={{ color: '#E4EFE6', fontSize: 11, fontWeight: '700' }}>
              {isBangla ? 'BVC যাচাইকৃত ভেট ও ২৪/৭ সহায়ক' : 'BVC-Verified Vets & 24/7 Care'}
            </Text>
          </View>
          <Text style={{ fontSize: 20, fontWeight: '700', color: '#FFFFFF', lineHeight: 28 }}>
            {isBangla
              ? 'দ্রুত ভেট খুঁজুন বা AI ভেটের সাথে কথা বলুন'
              : 'Find a verified vet or ask AI Vet now'}
          </Text>
          <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)', lineHeight: 19 }}>
            {isBangla
              ? 'অ্যাপয়েন্টমেন্ট বুকিং, টিকার রেকর্ড, জরুরি উদ্ধার ও দত্তক এক অ্যাপে।'
              : 'Appointments, vaccine cards, emergency rescue, and adoptions in one app.'}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppButton
              title={isBangla ? 'ভেট খুঁজুন' : 'Find Vet'}
              onPress={() => router.push('/map' as never)}
              variant="secondary"
              fullWidth
              style={{ backgroundColor: '#FFFFFF', borderWidth: 0 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton
              title={isBangla ? 'AI সহায়ক' : 'AI Vet'}
              onPress={() => router.push('/assistant' as never)}
              variant="outline"
              fullWidth
              style={{
                backgroundColor: 'rgba(255,255,255,0.14)',
                borderColor: 'rgba(255,255,255,0.28)',
              }}
            />
          </View>
        </View>
      </AppCard>

      {/* Featured Actions */}
      <View style={{ gap: spacing.sm }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
            {isBangla ? 'প্রধান সেবাসমূহ' : 'Core Services'}
          </Text>
          <Pressable
            onPress={() => router.push('/services' as never)}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 6,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accent }}>
              {isBangla ? 'সব দেখুন' : 'See all'}
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: spacing.sm }}>
          {FEATURED_TILES.map((item) => (
            <AppListTile
              key={item.id}
              title={isBangla ? item.titleBn : item.titleEn}
              subtitle={isBangla ? item.subtitleBn : item.subtitleEn}
              icon={item.icon}
              iconColor={item.badgeTone === 'danger' ? colors.emergency : colors.accent}
              iconBg={item.badgeTone === 'danger' ? colors.emergencySoft : colors.accentSoft}
              badge={isBangla ? item.badgeBn : item.badgeEn}
              badgeTone={item.badgeTone}
              onPress={() => router.push(item.route as never)}
            />
          ))}
        </View>
      </View>

      {/* Records & Daily Care */}
      <View style={{ gap: spacing.sm }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
          {isBangla ? 'বুকিং ও দৈনন্দিন যত্ন' : 'Bookings & Daily Care'}
        </Text>

        <View style={{ gap: spacing.sm }}>
          {QUICK_RECORDS.map((item) => (
            <AppListTile
              key={item.id}
              title={isBangla ? item.titleBn : item.titleEn}
              subtitle={isBangla ? item.subtitleBn : item.subtitleEn}
              icon={item.icon}
              onPress={() => router.push(item.route as never)}
            />
          ))}
        </View>
      </View>

      {/* Account & Preferences */}
      <View style={{ gap: spacing.sm }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
          {isBangla ? 'অ্যাকাউন্ট ও সেটিংস' : 'Account & Settings'}
        </Text>

        <View style={{ gap: spacing.sm }}>
          <AppListTile
            title={isBangla ? 'লগইন / অ্যাকাউন্ট' : 'Sign In / Account'}
            subtitle={isBangla ? 'ফোন বা ইমেইল OTP দিয়ে প্রবেশ করুন' : 'Sign in with phone or email OTP'}
            icon="check"
            onPress={() => router.push('/(auth)/login' as never)}
          />
          <AppListTile
            title={isBangla ? 'প্রোভাইডার ও শেল্টার' : 'Provider & Shelter Portal'}
            subtitle={isBangla ? 'ভেট ক্লিনিক, সিটার ও শেল্টার ড্যাশবোর্ড' : 'Vet clinic, sitter & shelter tools'}
            icon="clinic"
            onPress={() => router.push('/provider/dashboard' as never)}
          />
          <AppListTile
            title={isBangla ? 'গোপনীয়তা ও শর্তাবলী' : 'Privacy & Terms'}
            subtitle={isBangla ? 'ব্যবহারের নীতিমালা দেখুন' : 'Review terms of service & privacy'}
            icon="book"
            onPress={() => router.push('/privacy' as never)}
          />
        </View>
      </View>
    </AppScreen>
  );
}
