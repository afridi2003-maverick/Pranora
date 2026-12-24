import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocale } from '@pranora/i18n';
import { useSession } from '../../hooks/useSession';
import { Leaf, PawPrint } from '../../lib/icons';
import { useTheme } from '../theme/theme';
import { BiText } from './BiText';
import { Pill } from './Pill';
import { JoinButtons, LockedNote, ServiceInfoList } from './VisitorAccess';
import { SERVICE_GROUPS, type ServiceItem } from './services';

/** Same as the phone layout of the web ServicesSection: a photo card, then its services. */
export function ServicesSection({ navigate }: { navigate: (route: string) => void }) {
  const { isBangla } = useLocale();
  const { colors } = useTheme();
  const { isAuthenticated } = useSession();
  const card = { backgroundColor: colors.card, borderColor: colors.borderSubtle };

  return (
    <View style={styles.section}>
      <View style={styles.intro}>
        <View style={[styles.label, card]}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <BiText style={[styles.labelText, { color: colors.textSecondary }]} bn="সকল সেবা" en="All Services" />
        </View>
        <BiText
          block
          style={[styles.sectionTitle, { color: colors.text }]}
          bn="এক প্ল্যাটফর্মে প্রাণীর সম্পূর্ণ যত্ন"
          en="Complete care in one place"
        />
        {isAuthenticated ? (
          <Pill
            small
            arrow
            bn="সব সেবা দেখুন"
            en="Explore all services"
            color={colors.text}
            onPress={() => navigate('/services')}
            style={[styles.start, { backgroundColor: colors.card, borderColor: colors.borderMedium }]}
          />
        ) : (
          <LockedNote />
        )}
      </View>

      {SERVICE_GROUPS.map((group) => {
        const HeroIcon = group.heroIcon;
        return (
          <React.Fragment key={group.id}>
            <View style={[styles.photoCard, { borderColor: colors.borderSubtle }]}>
              <Image
                source={group.image.source}
                style={styles.photo}
                resizeMode="cover"
                accessibilityLabel={isBangla ? group.image.altBn : group.image.altEn}
              />
              <LinearGradient
                colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.photoTop}>
                <View style={styles.photoChip}>
                  <BiText style={styles.photoChipText} bn={group.headingBn} en={group.headingEn} />
                </View>
                <View style={styles.photoIcon}>
                  <HeroIcon size={16} color="#6FAF7A" />
                </View>
              </View>
              <BiText
                style={styles.photoCount}
                bn={`${group.items.length} টি সেবা`}
                en={`${group.items.length} services`}
              />
            </View>

            <View style={[styles.textCard, card]}>
              <View style={styles.leaf} pointerEvents="none">
                <Leaf size={144} color={colors.text} strokeWidth={1} />
              </View>
              <View style={styles.paw} pointerEvents="none">
                <PawPrint size={144} color={colors.text} strokeWidth={1} />
              </View>
              <View style={styles.groupText}>
                <BiText block style={[styles.groupTitle, { color: colors.text }]} bn={group.headingBn} en={group.headingEn} />
                <BiText
                  block
                  style={[styles.groupDescription, { color: colors.textSecondary }]}
                  bn={group.descriptionBn}
                  en={group.descriptionEn}
                />
              </View>
              {isAuthenticated ? (
                <>
                  <View style={styles.chips}>
                    {group.items.map((item) => (
                      <ServiceChip key={item.id} item={item} onPress={() => navigate(item.route)} />
                    ))}
                  </View>
                  <Pill
                    small
                    arrow
                    bn="আরও দেখুন"
                    en="Explore more"
                    color={colors.text}
                    onPress={() => navigate(group.primaryRoute)}
                    style={{ backgroundColor: colors.elevated, borderColor: colors.borderMedium }}
                  />
                </>
              ) : (
                <>
                  <ServiceInfoList items={group.items} />
                  <JoinButtons next={group.primaryRoute} />
                </>
              )}
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

function ServiceChip({ item, onPress }: { item: ServiceItem; onPress: () => void }) {
  const { isBangla } = useLocale();
  const { colors } = useTheme();
  const Icon = item.icon;
  const tone =
    item.badgeTone === 'urgent'
      ? { backgroundColor: colors.dangerSoft, borderColor: 'rgba(209,59,50,0.45)', color: colors.dangerText }
      : item.badgeTone === 'new'
        ? { backgroundColor: colors.tinted, borderColor: colors.accent, color: colors.accent }
        : { backgroundColor: colors.elevated, borderColor: colors.borderSubtle, color: colors.text };

  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="link"
      accessibilityHint={isBangla ? item.subtitleBn : item.subtitleEn}
      activeOpacity={0.8}
      style={[styles.chip, { backgroundColor: tone.backgroundColor, borderColor: tone.borderColor }]}
    >
      <Icon size={14} color={tone.color} />
      <BiText
        style={[styles.chipText, item.badgeTone && styles.chipTextBold, { color: tone.color }]}
        bn={item.titleBn}
        en={item.titleEn}
      />
      {item.badgeBn && (
        <View style={[styles.badge, { backgroundColor: item.badgeTone === 'urgent' ? colors.danger : colors.accent }]}>
          <BiText
            style={[styles.badgeText, { color: item.badgeTone === 'urgent' ? '#FFFFFF' : colors.onAccent }]}
            bn={item.badgeBn}
            en={item.badgeEn ?? item.badgeBn}
          />
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, gap: 12 },
  intro: { gap: 10, marginBottom: 20 },
  start: { alignSelf: 'flex-start', marginTop: 6 },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  labelText: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  sectionTitle: { fontSize: 28, lineHeight: 37, fontWeight: '500' },
  photoCard: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 20,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  photoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch' },
  photoChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  photoChipText: { color: '#FFFFFF', fontSize: 11, lineHeight: 17, fontWeight: '500' },
  photoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCount: { color: 'rgba(255,255,255,0.9)', fontSize: 12, lineHeight: 18, fontWeight: '500' },
  textCard: {
    minHeight: 320,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 24,
    gap: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaf: { position: 'absolute', left: -24, bottom: -24, opacity: 0.04, transform: [{ rotate: '12deg' }] },
  paw: { position: 'absolute', right: -24, top: -24, opacity: 0.04, transform: [{ rotate: '-12deg' }] },
  groupText: { gap: 8, alignSelf: 'stretch' },
  groupTitle: { fontSize: 24, lineHeight: 34, fontWeight: '500', textAlign: 'center' },
  groupDescription: { fontSize: 14, lineHeight: 23, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  chipTextBold: { fontWeight: '600' },
  badge: { borderRadius: 999, paddingHorizontal: 6 },
  badgeText: { fontSize: 10, lineHeight: 16, fontWeight: '600' },
});
