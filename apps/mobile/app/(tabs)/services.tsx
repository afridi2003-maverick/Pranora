import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { useAppStatus } from '../../hooks/useAppStatus';
import { useTheme } from '../../theme/ThemeProvider';
import { AppListTile, AppScreen, type AppIconName } from '../../components/ui';

interface ServiceCategoryGroup {
  id: string;
  headingBn: string;
  headingEn: string;
  items: {
    id: string;
    route: string;
    icon: AppIconName;
    titleBn: string;
    titleEn: string;
    subtitleBn: string;
    subtitleEn: string;
    badgeBn?: string;
    badgeEn?: string;
    badgeTone?: 'accent' | 'danger';
  }[];
}

const SERVICE_CATEGORIES: ServiceCategoryGroup[] = [
  {
    id: 'health',
    headingBn: 'স্বাস্থ্য',
    headingEn: 'Health',
    items: [
      {
        id: 'ai-vet',
        route: '/assistant',
        icon: 'sparkles',
        titleBn: 'AI ভেট সহায়ক',
        titleEn: 'AI Vet Assistant',
        subtitleBn: 'তাৎক্ষণিক প্রাথমিক পরামর্শ',
        subtitleEn: 'Instant primary pet care guidance',
        badgeBn: 'নতুন',
        badgeEn: 'New',
        badgeTone: 'accent',
      },
      {
        id: 'clinics',
        route: '/clinics',
        icon: 'clinic',
        titleBn: 'ভেট ক্লিনিক',
        titleEn: 'Vet Clinics',
        subtitleBn: 'ক্লিনিক খুঁজুন ও অ্যাপয়েন্টমেন্ট নিন',
        subtitleEn: 'Find a clinic and book a visit',
      },
      {
        id: 'map',
        route: '/map',
        icon: 'map',
        titleBn: 'কাছের ম্যাপ',
        titleEn: 'Map Near You',
        subtitleBn: 'কাছের হাসপাতাল ও অ্যাপয়েন্টমেন্ট',
        subtitleEn: 'Nearby hospitals & appointments',
      },
      {
        id: 'vaccination',
        route: '/vaccination',
        icon: 'vaccine',
        titleBn: 'টিকা ও চিকিৎসা',
        titleEn: 'Vaccines & Health',
        subtitleBn: 'টিকার সময়সূচি ও রেকর্ড',
        subtitleEn: 'Vaccine schedules & records',
      },
      {
        id: 'online-consult',
        route: '/online-consult',
        icon: 'video',
        titleBn: 'অনলাইন পরামর্শ',
        titleEn: 'Online Consult',
        subtitleBn: 'ভিডিও ও অডিও ভেট পরামর্শ',
        subtitleEn: 'Video & audio vet consultation',
      },
      {
        id: 'home-visit',
        route: '/services/home-visit',
        icon: 'home',
        titleBn: 'হোম ভিজিট',
        titleEn: 'Home Visit',
        subtitleBn: 'বাসায় গিয়ে ভেট চেকআপ',
        subtitleEn: 'At-home veterinary checkup',
      },
    ],
  },
  {
    id: 'care',
    headingBn: 'যত্ন ও প্রশিক্ষণ',
    headingEn: 'Care & Training',
    items: [
      {
        id: 'my-pets',
        route: '/pets',
        icon: 'paw',
        titleBn: 'আমার পোষা প্রাণী',
        titleEn: 'My Pets',
        subtitleBn: 'প্রোফাইল, QR ও মালিকানা',
        subtitleEn: 'Profiles, QR & ownership',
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
        id: 'care-tips',
        route: '/tips',
        icon: 'book',
        titleBn: 'যত্ন ও পরামর্শ',
        titleEn: 'Care Tips',
        subtitleBn: 'খাদ্য, আবহাওয়া ও স্বাস্থ্য গাইড',
        subtitleEn: 'Nutrition, weather & health guides',
      },
      {
        id: 'pet-training',
        route: '/training',
        icon: 'training',
        titleBn: 'পেট ট্রেনিং',
        titleEn: 'Pet Training',
        subtitleBn: 'ওবিডিয়েন্স ও আচরণ শিক্ষা',
        subtitleEn: 'Obedience & behavior training',
      },
      {
        id: 'pet-sitting',
        route: '/sitting',
        icon: 'walk',
        titleBn: 'সিটিং ও ওয়াকিং',
        titleEn: 'Sitting & Walking',
        subtitleBn: 'যাচাইকৃত পেট সিটার ও ওয়াকার',
        subtitleEn: 'Verified pet sitters & walkers',
      },
      {
        id: 'livestock',
        route: '/services/livestock',
        icon: 'livestock',
        titleBn: 'গবাদিপশু সেবা',
        titleEn: 'Livestock Care',
        subtitleBn: 'গরু, ছাগল, হাঁস ও মুরগির চিকিৎসা',
        subtitleEn: 'Vet care for cattle, goats, ducks and chickens',
      },
      {
        id: 'grooming',
        route: '/services/grooming',
        icon: 'scissors',
        titleBn: 'গ্রুমিং',
        titleEn: 'Grooming',
        subtitleBn: 'গোসল, লোম ছাঁটা ও নখ কাটা',
        subtitleEn: 'Bath, trim & hygiene care',
      },
      {
        id: 'boarding',
        route: '/services/boarding',
        icon: 'bed',
        titleBn: 'পেট বোর্ডিং',
        titleEn: 'Pet Boarding',
        subtitleBn: 'নিরাপদ পেট হোস্টেল ও ডে-কেয়ার',
        subtitleEn: 'Trusted pet hostel & daycare',
      },
    ],
  },
  {
    id: 'community',
    headingBn: 'কমিউনিটি ও উদ্ধার',
    headingEn: 'Community & Rescue',
    items: [
      {
        id: 'rescue-report',
        route: '/rescue/report',
        icon: 'emergency',
        titleBn: 'উদ্ধার রিপোর্ট',
        titleEn: 'Rescue Report',
        subtitleBn: 'আহত প্রাণীর তথ্য জানান',
        subtitleEn: 'Report an injured animal immediately',
        badgeBn: 'জরুরি',
        badgeEn: 'Urgent',
        badgeTone: 'danger',
      },
      {
        id: 'adoption',
        route: '/adoption',
        icon: 'heart',
        titleBn: 'দত্তক পোর্টাল',
        titleEn: 'Adoption Portal',
        subtitleBn: 'যাচাইকৃত প্রাণীদের দত্তক নিন',
        subtitleEn: 'Adopt verified rescued pets',
      },
      {
        id: 'shelters',
        route: '/map?service=shelter',
        icon: 'care',
        titleBn: 'শেল্টার',
        titleEn: 'Shelters',
        subtitleBn: 'কাছের প্রাণী আশ্রয়কেন্দ্র',
        subtitleEn: 'Animal shelters near you',
      },
      {
        id: 'lost-found',
        route: '/rescue/lost-found',
        icon: 'map-pin',
        titleBn: 'হারানো ও পাওয়া',
        titleEn: 'Lost & Found',
        subtitleBn: 'হারানো পোষা প্রাণী খুঁজুন বা জানান',
        subtitleEn: 'Report or find lost pets nearby',
      },
    ],
  },
  {
    id: 'shopping',
    headingBn: 'শপিং',
    headingEn: 'Shopping',
    items: [
      {
        id: 'pet-shop',
        route: '/shop',
        icon: 'shop',
        titleBn: 'প্রাণোরা শপ',
        titleEn: 'Pranora Shop',
        subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ',
        subtitleEn: 'Food, medicine & accessories',
      },
    ],
  },
];

export default function ServicesTabScreen() {
  const router = useRouter();
  const { isBangla } = useLocale();
  const { isOpen } = useAppStatus();
  const { colors, spacing } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 450);
  }, []);

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>
          {isBangla ? 'সকল সেবা' : 'All Services'}
        </Text>
        <Text style={{ fontSize: 13.5, color: colors.textMuted }}>
          {isBangla
            ? 'আপনার পোষা প্রাণীর প্রয়োজনে যেকোনো সেবা বেছে নিন'
            : 'Choose any service for your pet care needs'}
        </Text>
      </View>

      {SERVICE_CATEGORIES.map((group) => (
        <View key={group.id} style={{ gap: spacing.sm }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              color: colors.textMuted,
            }}
          >
            {isBangla ? group.headingBn : group.headingEn}
          </Text>
          <View style={{ gap: spacing.sm }}>
            {group.items.filter((item) => isOpen(item.route)).map((item) => (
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
      ))}
    </AppScreen>
  );
}
