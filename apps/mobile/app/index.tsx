import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';

type GroupTone = 'health' | 'care' | 'community' | 'shopping';

interface MobileServiceItem {
  id: string;
  route: string;
  icon: string;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  featured?: boolean;
  badgeBn?: string;
  badgeEn?: string;
  badgeTone?: 'new' | 'urgent';
}

interface MobileServiceGroup {
  id: GroupTone;
  headingBn: string;
  headingEn: string;
  dotColor: string;
  cardBg: string;
  iconBg: string;
  featuredBg: string;
  featuredBorder: string;
  featuredIconBg: string;
  items: MobileServiceItem[];
}

const SERVICE_GROUPS: MobileServiceGroup[] = [
  {
    id: 'health',
    headingBn: 'স্বাস্থ্য',
    headingEn: 'Health',
    dotColor: '#0EA5E9',
    cardBg: '#F0F9FF',
    iconBg: '#E0F2FE',
    featuredBg: '#ECFDF5',
    featuredBorder: '#6EE7B7',
    featuredIconBg: '#2F7B53',
    items: [
      {
        id: 'ai-vet',
        route: '/assistant',
        icon: '✨',
        titleBn: 'AI ভেট সহায়ক',
        titleEn: 'AI Vet Assistant',
        subtitleBn: 'তাৎক্ষণিক প্রাথমিক পরামর্শ',
        subtitleEn: 'Instant primary pet care guidance',
        featured: true,
        badgeBn: 'নতুন',
        badgeEn: 'New',
        badgeTone: 'new',
      },
      {
        id: 'vet-clinic',
        route: '/map',
        icon: '🩺',
        titleBn: 'ভেট ক্লিনিক',
        titleEn: 'Vet Clinics',
        subtitleBn: 'কাছের হাসপাতাল ও অ্যাপয়েন্টমেন্ট',
        subtitleEn: 'Nearby hospitals & appointments',
      },
      {
        id: 'vaccination',
        route: '/vaccination',
        icon: '💉',
        titleBn: 'টিকা ও চিকিৎসা',
        titleEn: 'Vaccines & Health',
        subtitleBn: 'টিকার সময়সূচি ও রেকর্ড',
        subtitleEn: 'Vaccine schedules & records',
      },
      {
        id: 'online-consult',
        route: '/online-consult',
        icon: '💻',
        titleBn: 'অনলাইন পরামর্শ',
        titleEn: 'Online Consult',
        subtitleBn: 'ভিডিও ও অডিও ভেট পরামর্শ',
        subtitleEn: 'Video & audio vet consultation',
      },
    ],
  },
  {
    id: 'care',
    headingBn: 'যত্ন',
    headingEn: 'Care',
    dotColor: '#2F7B53',
    cardBg: '#F0FDF4',
    iconBg: '#DCFCE7',
    featuredBg: '#ECFDF5',
    featuredBorder: '#6EE7B7',
    featuredIconBg: '#2F7B53',
    items: [
      {
        id: 'my-pets',
        route: '/pets',
        icon: '🐾',
        titleBn: 'আমার পোষা প্রাণী',
        titleEn: 'My Pets',
        subtitleBn: 'প্রোফাইল, QR ও মালিকানা',
        subtitleEn: 'Profiles, QR & ownership',
      },
      {
        id: 'reminders',
        route: '/reminders',
        icon: '🔔',
        titleBn: 'রিমাইন্ডার',
        titleEn: 'Reminders',
        subtitleBn: 'ওষুধ, খাবার ও টিকার অ্যালার্ট',
        subtitleEn: 'Meds, feeding & vaccine alerts',
      },
      {
        id: 'care-tips',
        route: '/tips',
        icon: '📚',
        titleBn: 'যত্ন ও পরামর্শ',
        titleEn: 'Care Tips',
        subtitleBn: 'খাদ্য, আবহাওয়া ও স্বাস্থ্য গাইড',
        subtitleEn: 'Nutrition, weather & health guides',
      },
      {
        id: 'pet-training',
        route: '/training',
        icon: '🎓',
        titleBn: 'পেট ট্রেনিং',
        titleEn: 'Pet Training',
        subtitleBn: 'ওবিডিয়েন্স ও আচরণ শিক্ষা',
        subtitleEn: 'Obedience & behavior training',
      },
      {
        id: 'pet-sitting',
        route: '/sitting',
        icon: '🐕',
        titleBn: 'সিটিং ও ওয়াকিং',
        titleEn: 'Sitting & Walking',
        subtitleBn: 'যাচাইকৃত পেট সিটার ও ওয়াকার',
        subtitleEn: 'Verified pet sitters & walkers',
      },
    ],
  },
  {
    id: 'community',
    headingBn: 'কমিউনিটি',
    headingEn: 'Community',
    dotColor: '#F97316',
    cardBg: '#FFF7ED',
    iconBg: '#FFEDD5',
    featuredBg: '#FFF1F2',
    featuredBorder: '#FDBA74',
    featuredIconBg: '#DC2626',
    items: [
      {
        id: 'rescue-report',
        route: '/rescue/report',
        icon: '🚨',
        titleBn: 'উদ্ধার রিপোর্ট',
        titleEn: 'Rescue Report',
        subtitleBn: 'আহত প্রাণীর তথ্য জানান',
        subtitleEn: 'Report an injured animal immediately',
        featured: true,
        badgeBn: 'জরুরি',
        badgeEn: 'Urgent',
        badgeTone: 'urgent',
      },
      {
        id: 'adoption',
        route: '/adoption',
        icon: '🏡',
        titleBn: 'দত্তক পোর্টাল',
        titleEn: 'Adoption Portal',
        subtitleBn: 'যাচাইকৃত প্রাণীদের দত্তক নিন',
        subtitleEn: 'Adopt verified rescued pets',
      },
    ],
  },
  {
    id: 'shopping',
    headingBn: 'শপিং',
    headingEn: 'Shopping',
    dotColor: '#A855F7',
    cardBg: '#FAF5FF',
    iconBg: '#F3E8FF',
    featuredBg: '#FAF5FF',
    featuredBorder: '#D8B4FE',
    featuredIconBg: '#7E22CE',
    items: [
      {
        id: 'pet-shop',
        route: '/shop',
        icon: '🛒',
        titleBn: 'পেট শপ',
        titleEn: 'Pet Shop',
        subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ',
        subtitleEn: 'Food, medicine & accessories',
      },
    ],
  },
];

export default function HomeScreen() {
  const router = useRouter();
  const { isBangla, toggleLocale } = useLocale();

  const navigate = (route: string) => {
    router.push(route as never);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Action Bar */}
      <View style={styles.topRow}>
        <View style={styles.brandBadge}>
          <View style={styles.pawBadge}>
            <View style={{ width: 13, height: 12, position: 'relative' }}>
              <View style={{ position: 'absolute', left: 0.5, top: 2.5, width: 2.6, height: 3.5, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
              <View style={{ position: 'absolute', left: 3.6, top: 0.3, width: 2.6, height: 3.7, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
              <View style={{ position: 'absolute', right: 3.6, top: 0.3, width: 2.6, height: 3.7, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
              <View style={{ position: 'absolute', right: 0.5, top: 2.5, width: 2.6, height: 3.5, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
              <View style={{ position: 'absolute', left: 2.8, bottom: 0.2, width: 7.4, height: 5.5, borderRadius: 4, backgroundColor: '#FFFFFF' }} />
            </View>
          </View>
          <Text style={styles.brandBadgeText}>
            {isBangla ? 'প্রাণোরা · পেট কেয়ার' : 'Pranora · Pet Care'}
          </Text>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity
            onPress={toggleLocale}
            style={styles.langBtn}
            activeOpacity={0.75}
          >
            <Text style={styles.langBtnText}>
              🌐 {isBangla ? 'EN' : 'বাংলা'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigate('/login')}
            style={styles.loginBtn}
            activeOpacity={0.8}
          >
            <Text style={styles.loginBtnText}>
              {isBangla ? 'লগইন' : 'Sign In'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Web-Matched Hero Section */}
      <View style={styles.heroCard}>
        <Text style={styles.heroTitleGreen}>
          {isBangla ? 'স্মার্ট পেট কেয়ার' : 'Smart Pet Care'}
        </Text>
        <Text style={styles.heroTitleDark}>
          {isBangla
            ? 'বাংলাদেশের পোষা প্রাণীদের জন্য'
            : 'for real-time pet health'}
        </Text>
        <Text style={styles.heroSubtitle}>
          {isBangla
            ? 'প্রাণোরা আপনাকে যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক AI পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের সাথে যুক্ত করে — সব এক জায়গায়।'
            : 'Pranora connects you with BVC-verified vets, real-time AI care guidance, urgent rescue, and trusted adoptions — all in one place.'}
        </Text>

        {/* Dual Pill CTAs */}
        <View style={styles.ctaRow}>
          <TouchableOpacity
            onPress={() => navigate('/map')}
            style={styles.primaryPill}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryPillText}>
              → {isBangla ? 'ভেট খুঁজুন' : 'Find a Vet'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigate('/services')}
            style={styles.secondaryPill}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryPillText}>
              {isBangla ? 'সেবাসমূহ দেখুন' : 'Explore Services'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 3 Trust Bullets + SOS */}
        <View style={styles.trustRow}>
          <Text style={styles.trustText}>
            • {isBangla ? 'BVC যাচাইকৃত ভেট' : 'BVC-verified vets'}
          </Text>
          <Text style={styles.trustText}>
            • {isBangla ? 'বাংলা ও ইংরেজি' : 'Bangla & English'}
          </Text>
          <TouchableOpacity onPress={() => navigate('/emergency')}>
            <Text style={styles.sosInlineText}>
              🚨 {isBangla ? '২৪/৭ জরুরি SOS' : '24/7 Emergency SOS'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* AI Triage Preview Card (Matches Web Phone Mockup) */}
      <View style={styles.triageCard}>
        <View style={styles.triageHeader}>
          <View>
            <Text style={styles.triageTitle}>
              {isBangla ? 'AI ভেট ট্রায়াজ' : 'AI Vet Triage'}
            </Text>
            <Text style={styles.triageSub}>
              ★ 5.0/5.0 · {isBangla ? '৬,০০০+ পেট অভিভাবক' : '6,000+ Pet Parents'}
            </Text>
          </View>
          <View style={styles.livePill}>
            <Text style={styles.livePillText}>
              ✨ {isBangla ? 'লাইভ' : 'Live'}
            </Text>
          </View>
        </View>

        <View style={styles.adviceBubble}>
          <View style={styles.adviceAvatar}>
            <Text style={{ fontSize: 16 }}>🩺</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.adviceAuthor}>Dr. Tanvir · 05:45</Text>
            <Text style={styles.adviceText}>
              {isBangla
                ? 'পানি পান করান এবং জ্বর থাকলে কাছের ক্লিনিকে সিরিয়াল বুক করুন।'
                : 'Keep your pet hydrated and book a nearby vet slot if fever persists.'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => navigate('/assistant')}
          style={styles.triageBtn}
          activeOpacity={0.85}
        >
          <Text style={styles.triageBtnText}>
            🤖 {isBangla ? 'AI ভেট সহায়ক খুলুন' : 'Open AI Vet Assistant'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Grouped "সকল সেবা" Section (Matches Web ServicesSection) */}
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>
            {isBangla ? 'সকল সেবা' : 'All Services'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            {isBangla
              ? 'আপনার পোষা প্রাণীর প্রয়োজনে যেকোনো সেবা বেছে নিন'
              : 'Choose any service for your pet care needs'}
          </Text>
        </View>
      </View>

      {SERVICE_GROUPS.map((group) => (
        <View key={group.id} style={styles.groupBlock}>
          <View style={styles.groupHeadingRow}>
            <View style={[styles.groupDot, { backgroundColor: group.dotColor }]} />
            <Text style={styles.groupHeadingText}>
              {isBangla ? group.headingBn : group.headingEn}
            </Text>
          </View>

          <View style={styles.cardsColumn}>
            {group.items.map((item) => {
              const isFeatured = Boolean(item.featured);
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => navigate(item.route)}
                  activeOpacity={0.8}
                  style={[
                    styles.serviceCard,
                    {
                      backgroundColor: isFeatured ? group.featuredBg : group.cardBg,
                      borderColor: isFeatured ? group.featuredBorder : '#E3EAE5',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconBox,
                      {
                        backgroundColor: isFeatured ? group.featuredIconBg : group.iconBg,
                      },
                    ]}
                  >
                    <Text style={styles.iconText}>{item.icon}</Text>
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardTitleRow}>
                      <Text style={styles.cardTitle}>
                        {isBangla ? item.titleBn : item.titleEn}
                      </Text>
                      {item.badgeBn && (
                        <View
                          style={[
                            styles.badge,
                            item.badgeTone === 'urgent'
                              ? styles.badgeUrgent
                              : styles.badgeNew,
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              item.badgeTone === 'urgent'
                                ? styles.badgeTextUrgent
                                : styles.badgeTextNew,
                            ]}
                          >
                            {isBangla ? item.badgeBn : item.badgeEn}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.cardSubtitle} numberOfLines={2}>
                      {isBangla ? item.subtitleBn : item.subtitleEn}
                    </Text>
                  </View>

                  <Text style={styles.arrowText}>→</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

      {/* Quick Shortcuts: Bookings, Medical & Notifications */}
      <View style={styles.quickRow}>
        <TouchableOpacity
          onPress={() => navigate('/bookings')}
          style={styles.quickPill}
          activeOpacity={0.8}
        >
          <Text style={styles.quickPillText}>
            📅 {isBangla ? 'আমার বুকিং' : 'My Bookings'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigate('/medical')}
          style={styles.quickPill}
          activeOpacity={0.8}
        >
          <Text style={styles.quickPillText}>
            📋 {isBangla ? 'মেডিকেল রেকর্ড' : 'Medical'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigate('/notifications')}
          style={styles.quickPill}
          activeOpacity={0.8}
        >
          <Text style={styles.quickPillText}>
            🔔 {isBangla ? 'বিজ্ঞপ্তি' : 'Alerts'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Emergency SOS Button */}
      <TouchableOpacity
        onPress={() => navigate('/emergency')}
        style={styles.emergencyBanner}
        activeOpacity={0.85}
      >
        <Text style={styles.emergencyBannerText}>
          🚨 {isBangla ? 'জরুরি সেবা (SOS) — কাছের খোলা ক্লিনিক' : 'Emergency SOS — Nearest Open Vet'}
        </Text>
      </TouchableOpacity>

      {/* Legal Footer */}
      <View style={styles.footer}>
        <TouchableOpacity onPress={() => navigate('/privacy')}>
          <Text style={styles.footerLink}>
            {isBangla ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.footerSep}>•</Text>
        <TouchableOpacity onPress={() => navigate('/terms')}>
          <Text style={styles.footerLink}>
            {isBangla ? 'ব্যবহারের শর্তাবলী' : 'Terms of Service'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FBF9',
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#E1F3E1',
    paddingLeft: 5,
    paddingRight: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pawBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#2F7B53',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D5A3F',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  langBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1F2A24',
  },
  loginBtn: {
    backgroundColor: '#2F7B53',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  loginBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  heroCard: {
    backgroundColor: '#EAF6EC',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#CBE7D0',
  },
  heroTitleGreen: {
    fontSize: 28,
    fontWeight: '800',
    color: '#2F7B53',
    lineHeight: 34,
  },
  heroTitleDark: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1F2A24',
    lineHeight: 32,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 14,
    color: '#5A6B60',
    lineHeight: 21,
    marginBottom: 14,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  primaryPill: {
    flex: 1,
    backgroundColor: '#2F7B53',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  primaryPillText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
  },
  secondaryPillText: {
    color: '#1F2A24',
    fontSize: 14,
    fontWeight: '700',
  },
  trustRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  trustText: {
    fontSize: 11,
    color: '#5A6B60',
    fontWeight: '500',
  },
  sosInlineText: {
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '700',
  },
  triageCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E3EAE5',
    overflow: 'hidden',
  },
  triageHeader: {
    backgroundColor: '#154537',
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  triageTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  triageSub: {
    color: '#B8E6B5',
    fontSize: 11,
    marginTop: 2,
  },
  livePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  livePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  adviceBubble: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  adviceAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E1F3E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adviceAuthor: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2F7B53',
    marginBottom: 2,
  },
  adviceText: {
    fontSize: 13,
    color: '#1F2A24',
    lineHeight: 19,
  },
  triageBtn: {
    marginHorizontal: 14,
    marginBottom: 14,
    backgroundColor: '#256E4C',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  triageBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeader: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2A24',
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#5A6B60',
    marginTop: 2,
  },
  groupBlock: {
    gap: 8,
  },
  groupHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  groupHeadingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A6B60',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  cardsColumn: {
    gap: 10,
  },
  serviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 20,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2A24',
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#5A6B60',
    lineHeight: 18,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeNew: {
    backgroundColor: '#D1FAE5',
  },
  badgeUrgent: {
    backgroundColor: '#FEE2E2',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  badgeTextNew: {
    color: '#256E4C',
  },
  badgeTextUrgent: {
    color: '#B91C1C',
  },
  arrowText: {
    fontSize: 16,
    color: '#5A6B60',
    fontWeight: '700',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  quickPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3EAE5',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  quickPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1F2A24',
  },
  emergencyBanner: {
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emergencyBannerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
  },
  footerLink: {
    fontSize: 12,
    color: '#5A6B60',
    textDecorationLine: 'underline',
  },
  footerSep: {
    fontSize: 12,
    color: '#94A3B8',
  },
});
