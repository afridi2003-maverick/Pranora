import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import { AnimatedHeadline, type HeadlineLine } from '../../features/home/AnimatedHeadline';
import { BiText } from '../../features/home/BiText';
import { HomeFooter } from '../../features/home/HomeFooter';
import { Pill } from '../../features/home/Pill';
import { ScrollStatement } from '../../features/home/ScrollStatement';
import { ServicesSection } from '../../features/home/ServicesSection';
import { EmergencyInfo } from '../../features/home/VisitorAccess';
import { SiteHeader } from '../../features/layout/SiteHeader';
import { useTheme } from '../../features/theme/theme';
import { useOpenRoute } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { ArrowUpRight, CalendarCheck, FileText, HeartHandshake, Siren, Sparkles } from '../../lib/icons';

// Swap image files in apps/mobile/assets/home/ anytime without touching JSX
const HERO_PHOTO = require('../../assets/home/hero-farmer.jpg');
const AI_VET_PHOTO = require('../../assets/home/ducks.jpg');
const ADOPTION_PHOTO = require('../../assets/home/adoption-duo.jpg');

const PARTNERS = ['DLS Vet Network', 'BVC Verified', 'SSLCommerz', 'Supabase', 'Pranora Care'];

/** Same sections, in the same order, as the phone layout of the web HomeDashboard. */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { isBangla } = useLocale();
  const { colors } = useTheme();
  const { isAuthenticated, profile, user } = useSession();
  const [scrolled, setScrolled] = useState(false);
  const [statementY, setStatementY] = useState(0);
  const [statementProgress, setStatementProgress] = useState(0);

  const navigate = useOpenRoute();
  const scroll = useRef<ScrollView>(null);
  const sections = useRef({ services: 0, emergency: 0 });
  const { section, at } = useLocalSearchParams<{ section?: 'services' | 'emergency'; at?: string }>();
  const scrollTo = (name: 'services' | 'emergency') =>
    scroll.current?.scrollTo({ y: sections.current[name] - insets.top - 72, animated: true });

  // While the screen is still loading its positions keep moving, so follow the section until it settles
  const pending = useRef<'services' | 'emergency' | null>(null);
  const placeSection = (name: 'services' | 'emergency', y: number) => {
    sections.current[name] = y;
    if (pending.current === name) scrollTo(name);
  };

  useEffect(() => {
    if (section !== 'services' && section !== 'emergency') return;
    pending.current = section;
    const start = setTimeout(() => scrollTo(section), 300);
    const settled = setTimeout(() => {
      if (pending.current === section) scrollTo(section);
      pending.current = null;
    }, 1500);
    return () => {
      clearTimeout(start);
      clearTimeout(settled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, at]);
  const card = { backgroundColor: colors.card, borderColor: colors.borderSubtle };
  const cardClear = `${colors.card}00`;

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = nativeEvent.contentOffset.y;
    setScrolled(y > 36);
    // Words light up while the sentence travels from 85% to 35% of the screen height
    const progress = (height * 0.85 - (statementY - y)) / (height * 0.5);
    setStatementProgress(Math.round(Math.max(0, Math.min(1, progress)) * 40) / 40);
  };

  // The photo is 16:9. Show the same part as the web: 80% from the left.
  const heroWidth = width - 24;
  const [heroHeight, setHeroHeight] = useState(height * 0.8);
  const photoWidth = Math.max(heroWidth, (heroHeight * 16) / 9);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        onScroll={handleScroll}
        onScrollBeginDrag={() => (pending.current = null)}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        {/* A. Hero */}
        <View
          onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}
          style={[
            styles.hero,
            { minHeight: height * 0.8, marginTop: 12, borderColor: colors.borderSubtle, paddingTop: insets.top + 88 },
          ]}
        >
          <Image
            source={HERO_PHOTO}
            resizeMode="cover"
            accessibilityLabel={
              isBangla
                ? 'সবুজ ধানখেতের পাশে গরু দিয়ে জমি চাষ করছেন বাংলাদেশি কৃষক'
                : 'Bangladeshi farmer ploughing his land with cattle beside a green rice field'
            }
            style={{
              position: 'absolute',
              top: 0,
              left: -(photoWidth - heroWidth) * 0.8,
              width: photoWidth,
              height: heroHeight,
            }}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(16,20,15,0)', 'rgba(16,20,15,0.15)', 'rgba(16,20,15,0.72)', 'rgba(16,20,15,0.72)', colors.bg]}
            locations={[0, 0.32, 0.66, 0.93, 1]}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.heroTop}>
            <View style={styles.chipRow}>
              <View style={styles.glassChip}>
                <View style={styles.chipDot} />
                <BiText style={styles.chipText} bn="প্রাণী ও খামার সেবা" en="Animal & Farm Care" />
              </View>
              {isAuthenticated && (
                <View style={[styles.glassChip, styles.welcomeChip]}>
                  <BiText
                    style={styles.chipText}
                    bn={`স্বাগতম, ${profile?.full_name || user?.phone || 'অভিভাবক'}`}
                    en={`Welcome, ${profile?.full_name || user?.phone || 'Pet Parent'}`}
                  />
                </View>
              )}
            </View>
            <AnimatedHeadline lines={HEADLINE} />
          </View>

          <View style={styles.heroBottom}>
            <TouchableOpacity
              onPress={() => navigate('/assistant')}
              accessibilityRole="link"
              activeOpacity={0.85}
              style={styles.aiCard}
            >
              <View style={styles.aiPhoto}>
                <Image source={AI_VET_PHOTO} style={styles.fill} resizeMode="cover" />
                <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} style={StyleSheet.absoluteFill} />
                <View style={styles.aiChip}>
                  <Sparkles size={12} color="#6FAF7A" />
                  <BiText style={styles.aiChipText} bn="২৪/৭ সহায়ক" en="24/7 Assistant" />
                </View>
              </View>
              <View style={styles.aiRow}>
                <View style={{ flex: 1 }}>
                  <BiText style={styles.aiTitle} bn="AI ভেট সহায়ক" en="AI Vet Assistant" />
                  <BiText style={styles.aiSubtitle} bn="তাৎক্ষণিক প্রাথমিক পরামর্শ" en="Instant primary care guidance" />
                </View>
                <View style={styles.aiArrow}>
                  <ArrowUpRight size={16} color="#FFFFFF" />
                </View>
              </View>
            </TouchableOpacity>

            <BiText
              block
              style={styles.heroText}
              bn="প্রাণোরা আপনাকে যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক AI পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের সাথে যুক্ত করে — সব এক জায়গায়।"
              en="Pranora connects you with verified vets, instant AI advice, urgent rescue, and trusted adoptions — all in one place."
            />
            <View style={styles.actions}>
              <Pill
                arrow
                bn={isAuthenticated ? 'ভেট খুঁজুন' : 'সাইন আপ করুন'}
                en={isAuthenticated ? 'Find a Vet' : 'Sign Up'}
                color="#10140F"
                onPress={() => navigate(isAuthenticated ? '/clinics' : '/signup')}
                style={styles.whitePill}
              />
              <Pill
                bn="সেবাসমূহ দেখুন"
                en="Explore Services"
                color="#FFFFFF"
                onPress={() => (isAuthenticated ? navigate('/services') : scrollTo('services'))}
                style={styles.ghostPill}
              />
            </View>
          </View>
        </View>

        {/* B. Trust strip */}
        <View style={[styles.trust, { borderColor: colors.borderSubtle }]}>
          <BiText
            style={[styles.trustLabel, { color: colors.textDisabled }]}
            bn="বিশ্বস্ত ইকোসিস্টেম"
            en="Trusted Ecosystem"
          />
          <View style={styles.partners}>
            {PARTNERS.map((name) => (
              <Text key={name} style={[styles.trustLabel, { color: colors.textSecondary }]}>
                {name}
              </Text>
            ))}
          </View>
        </View>

        {/* C. Mission statement */}
        <View style={styles.statement} onLayout={(e) => setStatementY(e.nativeEvent.layout.y)}>
          <ScrollStatement progress={statementProgress} />
        </View>

        {/* D. Adoption and emergency rescue */}
        <View style={styles.duo}>
          <TouchableOpacity
            onPress={() => navigate('/adoption')}
            accessibilityRole="link"
            activeOpacity={0.9}
            style={[styles.card, styles.adoption, card]}
          >
            <Image
              source={ADOPTION_PHOTO}
              resizeMode="cover"
              accessibilityLabel={
                isBangla ? 'পাশাপাশি বসে থাকা একটি দেশি কুকুর ও একটি বিড়াল' : 'A local dog and a cat sitting side by side'
              }
              style={styles.fill}
            />
            <LinearGradient
              colors={[cardClear, `${colors.card}B3`, colors.card]}
              locations={[0.35, 0.6, 0.75]}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.adoptionTop}>
              <View style={styles.photoChip}>
                <HeartHandshake size={14} color="#6FAF7A" />
                <BiText style={styles.chipText} bn="দত্তক পোর্টাল" en="Adoption Portal" />
              </View>
              <View style={styles.photoArrow}>
                <ArrowUpRight size={16} color="#FFFFFF" />
              </View>
            </View>
            <View style={styles.adoptionText}>
              <BiText
                block
                style={[styles.cardTitle, { color: colors.text }]}
                bn="যাচাইকৃত উদ্ধারকৃত প্রাণীকে দিন নতুন ঘর"
                en="Give a verified rescued pet a loving home"
              />
              <BiText
                block
                style={[styles.cardText, { color: colors.textSecondary }]}
                bn="শেল্টার ও উদ্ধারকারীদের যাচাইকৃত প্রোফাইল দেখে নিরাপদভাবে দত্তক নিন।"
                en="Browse health-checked profiles from verified shelters and rescuers."
              />
            </View>
          </TouchableOpacity>

          <View style={[styles.card, styles.rescue, card, { borderColor: 'rgba(209,59,50,0.3)' }]}>
            <View
              style={[styles.tag, { backgroundColor: colors.dangerSoft, borderColor: 'rgba(209,59,50,0.35)' }]}
            >
              <Siren size={14} color={colors.dangerText} />
              <BiText style={[styles.tagText, { color: colors.dangerText }]} bn="জরুরি উদ্ধার" en="Emergency Rescue" />
            </View>
            <BiText
              block
              style={[styles.rescueTitle, { color: colors.text }]}
              bn="রাস্তায় আহত প্রাণী দেখেছেন?"
              en="Spotted an injured animal on the street?"
            />
            <BiText
              block
              style={[styles.cardText, { color: colors.textSecondary }]}
              bn="দ্রুত ছবি ও লোকেশনসহ উদ্ধার রিপোর্ট পাঠান, যাতে কাছের স্বেচ্ছাসেবক ও শেল্টার টিম দ্রুত সাড়া দিতে পারে।"
              en="Send a quick rescue report with photo and location so nearby volunteers and shelters can respond quickly."
            />
            <View style={styles.actions}>
              <Pill
                arrow
                bn="উদ্ধার রিপোর্ট"
                en="Report Rescue"
                color="#FFFFFF"
                onPress={() => navigate('/rescue/report')}
                style={{ backgroundColor: colors.danger }}
              />
              <Pill
                small
                bn="২৪/৭ জরুরি"
                en="24/7 SOS"
                color={colors.text}
                onPress={() => (isAuthenticated ? navigate('/emergency') : scrollTo('emergency'))}
                style={[styles.sosPill, { backgroundColor: colors.elevated, borderColor: colors.borderMedium }]}
              />
            </View>
          </View>
        </View>

        {/* E. Services */}
        {!isAuthenticated && (
          <View onLayout={(e) => placeSection('emergency', e.nativeEvent.layout.y)}>
            <EmergencyInfo />
          </View>
        )}
        <View onLayout={(e) => placeSection('services', e.nativeEvent.layout.y)}>
          <ServicesSection navigate={navigate} />
        </View>

        {/* Bookings and medical records */}
        <View style={[styles.card, styles.records, card]}>
          <View style={[styles.tag, { backgroundColor: colors.tinted, borderColor: 'transparent' }]}>
            <CalendarCheck size={14} color={colors.accent} />
            <BiText style={[styles.tagText, { color: colors.accent }]} bn="ম্যানেজমেন্ট ও বুকিং" en="Bookings & Records" />
          </View>
          <BiText
            block
            style={[styles.cardTitle, { color: colors.text }]}
            bn="আমার বুকিং ও মেডিকেল রেকর্ড"
            en="My Bookings & Medical History"
          />
          <BiText
            block
            style={[styles.cardText, { color: colors.textSecondary }]}
            bn="আপনার আসন্ন ভেট অ্যাপয়েন্টমেন্ট, প্রেসক্রিপশন এবং পূর্ববর্তী ভিজিট নোট দেখুন।"
            en="View your upcoming vet appointments, prescriptions, and past clinical visit notes."
          />
          <View style={styles.actions}>
            <Pill
              arrow
              bn="আমার বুকিং"
              en="My Bookings"
              color={colors.buttonText}
              onPress={() => navigate('/bookings')}
              style={{ backgroundColor: colors.button }}
            />
            <Pill
              icon={FileText}
              iconColor={colors.accent}
              bn="মেডিকেল রেকর্ড"
              en="Medical History"
              color={colors.text}
              onPress={() => navigate('/medical')}
              style={{ backgroundColor: colors.elevated, borderColor: colors.borderMedium }}
            />
          </View>
        </View>

        {/* F. Footer */}
        <HomeFooter navigate={navigate} />
      </ScrollView>

      <View style={styles.header} pointerEvents="box-none">
        <SiteHeader overHero={!scrolled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  hero: {
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#10140F',
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 32,
    justifyContent: 'space-between',
  },
  heroTop: { gap: 20 },
  heroBottom: { gap: 24 },
  headline: { color: '#FFFFFF', fontSize: 32, lineHeight: 40, fontWeight: '600' },
  heroText: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 23 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  welcomeChip: { backgroundColor: 'rgba(111,175,122,0.25)', borderColor: 'rgba(111,175,122,0.35)' },
  chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6FAF7A' },
  chipText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '500' },
  whitePill: { backgroundColor: '#FFFFFF' },
  ghostPill: { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.25)' },

  aiCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 12,
    gap: 12,
  },
  aiPhoto: { height: 112, borderRadius: 12, overflow: 'hidden' },
  aiChip: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  aiChipText: { color: '#FFFFFF', fontSize: 11, lineHeight: 17, fontWeight: '500' },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  aiTitle: { color: '#FFFFFF', fontSize: 14, lineHeight: 21, fontWeight: '600' },
  aiSubtitle: { color: 'rgba(255,255,255,0.7)', fontSize: 12, lineHeight: 18 },
  aiArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  trust: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 16,
    gap: 12,
    alignItems: 'center',
  },
  trustLabel: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  partners: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 32, rowGap: 8 },
  statement: { paddingVertical: 64 },

  duo: { paddingHorizontal: 16, paddingBottom: 64, gap: 12 },
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden', padding: 24 },
  cardTitle: { fontSize: 20, lineHeight: 29, fontWeight: '500' },
  cardText: { fontSize: 14, lineHeight: 22 },
  adoption: { minHeight: 340, justifyContent: 'space-between' },
  adoptionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adoptionText: { gap: 6 },
  photoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  photoArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rescue: { gap: 16 },
  rescueTitle: { fontSize: 24, lineHeight: 34, fontWeight: '500' },
  sosPill: { alignSelf: 'center', paddingVertical: 11 },
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  tagText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  records: { marginHorizontal: 16, marginTop: 64, gap: 12 },
});

const HEADLINE: HeadlineLine[] = [
  { bn: 'খামার, ভেট ও দত্তক', en: 'Farm, Vet & Adoption', style: styles.headline },
  { bn: 'প্রতিটি প্রাণীর যত্নে প্রাণোরা', en: 'Care for Every Animal', style: styles.headline },
];
