/**
 * apps/mobile/app/admin/moderation.tsx
 * Task: ADM-2 — Admin Content Moderation & Abuse Prevention
 * Owner: Afridi | Sprint: S5
 */

import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Switch } from 'react-native';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  TextInput,
} from '../../features/theme/primitives';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import {
  getModerationQueueCount,
  listContentReports,
  moderateContent,
  type ContentReportItem,
  type ModerationAction,
} from '@pranora/api';
import { Btn } from '../../features/payments/kit';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import type { ModerationStatus, ReportTarget } from '@pranora/types';

const MOCK_REPORTS: ContentReportItem[] = [
  {
    id: 'rep-001',
    reporter_id: 'usr-201',
    target_type: 'adoption_listing',
    target_id: 'adp-771',
    reason: 'fake',
    details: 'বিদেশী সাইট থেকে পার্সিয়ান বিড়ালের ছবি চুরি করে দেওয়া হয়েছে। যোগাযোগের পর অগ্রিম ৩০০০ টাকা বিকাশ করতে বলা হচ্ছে।',
    evidence_urls: [],
    status: 'open',
    moderator_id: null,
    moderator_notes: null,
    action_taken: 'none',
    resolved_at: null,
    created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    reporter_name: 'তানভীর হাসান',
    reporter_phone: '+8801712345678',
    target_title: 'Pure Persian Kitten for Free Adoption (Dhaka)',
  },
  {
    id: 'rep-002',
    reporter_id: 'usr-202',
    target_type: 'provider',
    target_id: 'prv-330',
    reason: 'inaccurate_info',
    details: 'উক্ত ভেট ক্লিনিকটি স্থানান্তরিত হয়েছে। প্রোফাইলে এখনো পুরনো ঠিকানা ও বন্ধ ফোন নম্বর দেওয়া আছে।',
    evidence_urls: [],
    status: 'open',
    moderator_id: null,
    moderator_notes: null,
    action_taken: 'none',
    resolved_at: null,
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    reporter_name: 'ডাঃ ফারহানা কবির',
    reporter_phone: '+8801819283746',
    target_title: 'Central Pet Care & Vet Hospital',
  },
  {
    id: 'rep-003',
    reporter_id: 'usr-203',
    target_type: 'animal_report',
    target_id: 'rsc-882',
    reason: 'spam',
    details: 'উদ্ধার রিপোর্ট নয়, বরং এটি একটি পেট ফুড বিক্রির বিজ্ঞাপনী পোস্ট।',
    evidence_urls: [],
    status: 'open',
    moderator_id: null,
    moderator_notes: null,
    action_taken: 'none',
    resolved_at: null,
    created_at: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    reporter_name: 'মাহমুদুল হক',
    reporter_phone: '+8801911223344',
    target_title: 'Imported Royal Canin Cat Food 10kg Discount',
  },
];

const TARGET_ICONS: Record<ReportTarget, string> = {
  adoption_listing: '🐾',
  animal_report: '🚑',
  provider: '🏥',
  user: '👤',
  review: '⭐',
};

const TARGET_NAMES: Record<ReportTarget, { bn: string; en: string }> = {
  adoption_listing: { bn: 'অ্যাডপশন', en: 'Adoption' },
  animal_report: { bn: 'উদ্ধার', en: 'Rescue' },
  provider: { bn: 'ক্লিনিক', en: 'Clinic' },
  user: { bn: 'প্রোফাইল', en: 'User' },
  review: { bn: 'রিভিউ', en: 'Review' },
};

const REASON_NAMES: Record<string, { bn: string; en: string }> = {
  fake: { bn: 'ভুয়া লিস্টিং', en: 'Fake listing' },
  scam: { bn: 'আর্থিক জালিয়াতি', en: 'Fraud / scam' },
  animal_cruelty: { bn: 'প্রাণী নির্যাতন', en: 'Animal cruelty' },
  abusive: { bn: 'হয়রানিমূলক আচরণ', en: 'Abusive behaviour' },
  inaccurate_info: { bn: 'ভুল তথ্য', en: 'Inaccurate info' },
  spam: { bn: 'স্প্যাম / বিজ্ঞাপন', en: 'Spam' },
  duplicate: { bn: 'প্রতিলিপি', en: 'Duplicate' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

const PAGE_SIZE = 20;

interface ModerationData {
  reports: ContentReportItem[];
  hasMore: boolean;
  /** Open reports, whatever the filters show. */
  open: number;
}

export default function AdminModerationScreen() {
  const { t: translate, locale } = useLocale();
  const isBn = locale === 'bn';

  const [statusTab, setStatusTab] = useState<ModerationStatus | 'all'>('open');
  const [targetFilter, setTargetFilter] = useState<ReportTarget | 'all'>('all');
  const [selectedReport, setSelectedReport] = useState<ContentReportItem | null>(null);
  const [actionType, setActionType] = useState<ModerationAction>('removed');
  const [moderatorNotes, setModeratorNotes] = useState('');
  const [blockUserChecked, setBlockUserChecked] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [{ reports, hasMore, open }, state] = useLiveData<ModerationData>(
    async (client) => {
      const [found, counts] = await Promise.all([
        listContentReports(client, {
          status: statusTab,
          targetType: targetFilter,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        }),
        getModerationQueueCount(client),
      ]);
      return { reports: found.reports, hasMore: found.count > (page + 1) * PAGE_SIZE, open: counts.open };
    },
    {
      empty: { reports: [], hasMore: false, open: 0 },
      sample: {
        reports: MOCK_REPORTS.filter(
          (r) =>
            (statusTab === 'all' || r.status === statusTab) &&
            (targetFilter === 'all' || r.target_type === targetFilter)
        ),
        hasMore: false,
        open: MOCK_REPORTS.length,
      },
      deps: [statusTab, targetFilter, page],
    }
  );

  // The last report of a page was dealt with: show the page before it
  useEffect(() => {
    if (state.status === 'ready' && reports.length === 0 && page > 0) setPage(page - 1);
  }, [state.status, reports.length, page]);

  function openModal(report: ContentReportItem, action: ModerationAction) {
    setSelectedReport(report);
    setActionType(action);
    setModeratorNotes('');
    setActionError(null);
    setBlockUserChecked(action === 'user_blocked');
  }

  async function handleConfirmAction() {
    if (!selectedReport) return;
    const reportId = selectedReport.id;
    setActionLoading(true);
    const { error } = await state.save(async (client) => {
      await moderateContent(client, {
        reportId,
        action: actionType,
        notes: moderatorNotes.trim() || undefined,
        blockUser: blockUserChecked,
      });
    });
    setActionLoading(false);
    if (error) setActionError(error);
    else setSelectedReport(null);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>
            {isBn ? '🛡️ মডারেশন ও নিরাপত্তা' : '🛡️ Content Moderation'}
          </Text>
          <Text style={styles.subtitle}>
            {isBn
              ? 'ভুয়া লিস্টিং ও অপব্যবহার নিয়ন্ত্রণ'
              : 'Review fake listings, spam & abuse'}
          </Text>
        </View>

        {/* Status Filter Tabs */}
        <View style={styles.tabBar}>
          {(['open', 'actioned', 'dismissed', 'all'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabButton, statusTab === tab && styles.tabButtonActive]}
              onPress={() => {
                setPage(0);
                setStatusTab(tab);
              }}
            >
              <Text style={[styles.tabText, statusTab === tab && styles.tabTextActive]}>
                {tab === 'open'
                  ? `${isBn ? 'অপেক্ষামান' : 'Pending'} (${formatNumber(open, locale)})`
                  : tab === 'actioned'
                  ? isBn
                    ? 'পদক্ষেপ সম্পন্ন'
                    : 'Actioned'
                  : tab === 'dismissed'
                  ? isBn
                    ? 'বাতিল'
                    : 'Dismissed'
                  : isBn
                  ? 'সকল'
                  : 'All'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Target Filter Scroll */}
        <View style={styles.filterScrollWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {(['all', 'adoption_listing', 'animal_report', 'provider', 'user', 'review'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.chip, targetFilter === t && styles.chipActive]}
                onPress={() => {
                  setPage(0);
                  setTargetFilter(t);
                }}
              >
                <Text style={[styles.chipText, targetFilter === t && styles.chipTextActive]}>
                  {t === 'all'
                    ? isBn
                      ? 'সকল'
                      : 'All'
                    : `${TARGET_ICONS[t]} ${isBn ? TARGET_NAMES[t].bn : TARGET_NAMES[t].en}`}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Report Cards */}
        <LoadGate state={state}>
        <FlatList
          data={reports}
          refreshing={state.refreshing}
          onRefresh={state.refresh}
          ListFooterComponent={
            page > 0 || hasMore ? (
              <View style={styles.actionRow}>
                <Btn
                  flex
                  kind="secondary"
                  disabled={page === 0}
                  label={translate('dash-work:common.previous')}
                  onPress={() => setPage(page - 1)}
                />
                <Btn
                  flex
                  kind="secondary"
                  disabled={!hasMore}
                  label={translate('dash-work:common.next')}
                  onPress={() => setPage(page + 1)}
                />
              </View>
            ) : null
          }
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.badgeRow}>
                <View style={styles.targetBadge}>
                  <Text style={styles.targetBadgeText}>
                    {TARGET_ICONS[item.target_type]}{' '}
                    {isBn ? TARGET_NAMES[item.target_type].bn : TARGET_NAMES[item.target_type].en}
                  </Text>
                </View>
                <View style={styles.reasonBadge}>
                  <Text style={styles.reasonBadgeText}>
                    {REASON_NAMES[item.reason]?.[isBn ? 'bn' : 'en'] ?? item.reason}
                  </Text>
                </View>
              </View>

              <Text style={styles.targetTitle}>{item.target_title || item.target_id}</Text>
              <Text style={styles.detailsText}>{item.details || (isBn ? 'কোনো বিবরণ দেওয়া হয়নি।' : 'No details provided.')}</Text>

              <View style={styles.metaRow}>
                <Text style={styles.reporterText}>
                  👤 {[item.reporter_name ?? '—', item.reporter_phone, formatDateTime(item.created_at, locale)].filter(Boolean).join(' • ')}
                </Text>
              </View>

              {item.status === 'open' ? (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnDanger]}
                    onPress={() => openModal(item, 'removed')}
                  >
                    <Text style={styles.btnDangerText}>{isBn ? '🚫 সরান' : '🚫 Remove'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnOutline]}
                    onPress={() => openModal(item, 'user_blocked')}
                  >
                    <Text style={styles.btnOutlineText}>{isBn ? '⛔ ব্লক' : '⛔ Block'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => openModal(item, 'dismissed')}
                  >
                    <Text style={styles.btnGhostText}>{isBn ? 'বাতিল' : 'Dismiss'}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.resolvedBadge}>
                  <Text style={styles.resolvedText}>
                    ✓ {item.status === 'actioned' ? (isBn ? 'পদক্ষেপ গৃহীত' : 'Resolved') : (isBn ? 'বাতিলকৃত' : 'Dismissed')}
                  </Text>
                </View>
              )}
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {isBn ? 'কোনো রিপোর্ট পাওয়া যায়নি' : 'No reports found'}
              </Text>
            </View>
          }
        />
        </LoadGate>

        {/* Moderation Confirmation Modal */}
        <Modal
          visible={Boolean(selectedReport)}
          animationType="fade"
          transparent
          onRequestClose={() => setSelectedReport(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {actionType === 'dismissed'
                  ? isBn
                    ? 'রিপোর্ট বাতিল'
                    : 'Dismiss Report'
                  : actionType === 'user_blocked'
                  ? isBn
                    ? 'ইউজার ব্লক'
                    : 'Block Abusive User'
                  : isBn
                  ? 'কন্টেন্ট অপসারণ'
                  : 'Remove Fake/Spam Content'}
              </Text>

              <Text style={styles.modalPrompt}>
                {isBn
                  ? 'প্রশাসক নোট / সিদ্ধান্তের কারণ:'
                  : 'Moderator Notes (Audit Log):'}
              </Text>

              <TextInput
                style={styles.textInput}
                multiline
                numberOfLines={3}
                placeholder={isBn ? 'সিদ্ধান্তের কারণ লিখুন...' : 'Reason for this decision...'}
                value={moderatorNotes}
                onChangeText={setModeratorNotes}
              />

              {actionType !== 'dismissed' && (
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>
                    {isBn ? 'সংশ্লিষ্ট অ্যাকাউন্ট ব্লক করুন' : 'Block user account'}
                  </Text>
                  <Switch
                    value={blockUserChecked}
                    onValueChange={setBlockUserChecked}
                    trackColor={{ true: '#16a34a', false: '#cbd5e1' }}
                  />
                </View>
              )}

              {actionError && <Text style={styles.reasonBadgeText}>{actionError}</Text>}

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnGhost, { flex: 1 }]}
                  onPress={() => setSelectedReport(null)}
                >
                  <Text style={styles.btnGhostText}>{isBn ? 'বাতিল' : 'Cancel'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.btn,
                    actionType === 'dismissed' ? styles.btnOutline : styles.btnDanger,
                    { flex: 1 },
                  ]}
                  onPress={() => void handleConfirmAction()}
                  disabled={actionLoading}
                >
                  <Text
                    style={
                      actionType === 'dismissed' ? styles.btnOutlineText : styles.btnDangerText
                    }
                  >
                    {actionLoading
                      ? '...'
                      : isBn
                      ? 'নিশ্চিত করুন'
                      : 'Confirm'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fafc' },
  container: { flex: 1, paddingHorizontal: 16 },
  header: { paddingVertical: 14 },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b', marginTop: 2 },
  tabBar: { flexDirection: 'row', backgroundColor: '#e2e8f0', borderRadius: 8, padding: 3, marginBottom: 10 },
  tabButton: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6 },
  tabButtonActive: { backgroundColor: '#ffffff', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2 },
  tabText: { fontSize: 11, color: '#64748b', fontWeight: '500' },
  tabTextActive: { color: '#0f172a', fontWeight: '700' },
  filterScrollWrapper: { marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#15803d', borderColor: '#15803d' },
  chipText: { fontSize: 12, color: '#475569', fontWeight: '500' },
  chipTextActive: { color: '#ffffff', fontWeight: '600' },
  listContent: { paddingBottom: 24 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  targetBadge: { backgroundColor: '#f1f5f9', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  targetBadgeText: { fontSize: 11, color: '#334155', fontWeight: '600' },
  reasonBadge: { backgroundColor: '#fee2e2', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  reasonBadgeText: { fontSize: 10, color: '#dc2626', fontWeight: '700' },
  targetTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 4 },
  detailsText: { fontSize: 13, color: '#334155', lineHeight: 18, backgroundColor: '#f8fafc', padding: 8, borderRadius: 6, marginBottom: 8 },
  metaRow: { marginBottom: 10 },
  reporterText: { fontSize: 11, color: '#64748b' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  btnDanger: { backgroundColor: '#dc2626' },
  btnDangerText: { color: '#ffffff', fontWeight: '600', fontSize: 12 },
  btnOutline: { borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff' },
  btnOutlineText: { color: '#334155', fontWeight: '600', fontSize: 12 },
  btnGhost: { backgroundColor: 'transparent' },
  btnGhostText: { color: '#64748b', fontWeight: '500', fontSize: 12 },
  resolvedBadge: { backgroundColor: '#dcfce7', borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, alignSelf: 'flex-start' },
  resolvedText: { color: '#16a34a', fontSize: 12, fontWeight: '600' },
  emptyContainer: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#94a3b8', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 18, width: '100%', maxWidth: 400 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  modalPrompt: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 6 },
  textInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, fontSize: 13, textAlignVertical: 'top', height: 80, marginBottom: 12 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  switchLabel: { fontSize: 12, color: '#334155' },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
});
