import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocale } from '@pranora/i18n';
import type { NotificationItem } from '@pranora/api';
import { useTheme } from '../theme/ThemeProvider';
import { AppCard, AppStateView } from '../components/ui';

const MOCK_MOBILE_NOTIFICATIONS: NotificationItem[] = [
  {
    id: '1',
    userId: 'mock-user-1',
    titleBn: 'জরুরি উদ্ধার রিপোর্ট',
    titleEn: 'Urgent Rescue Report',
    bodyBn: 'ধানমন্ডি লেক এলাকায় আহত বিড়ালের রিপোর্ট পাওয়া গেছে — দ্রুত মনোযোগ দিন।',
    bodyEn: 'Injured cat reported near Dhanmondi Lake area — needs immediate attention.',
    data: { screen: 'rescue', id: 'rsc-001' },
    channel: 'in_app',
    readAt: null,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: '2',
    userId: 'mock-user-1',
    titleBn: 'বুকিং নিশ্চিত হয়েছে',
    titleEn: 'Booking Confirmed',
    bodyBn: 'আপনার ভেট ক্লিনিক ভিজিট বুকিং (PRN-24K7Q9) সফলভাবে নিশ্চিত হয়েছে।',
    bodyEn: 'Your clinic visit booking (PRN-24K7Q9) has been confirmed.',
    data: { screen: 'booking', id: 'PRN-24K7Q9' },
    channel: 'in_app',
    readAt: null,
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
  {
    id: '3',
    userId: 'mock-user-1',
    titleBn: 'টিকার স্মরণিকা',
    titleEn: 'Vaccine Reminder',
    bodyBn: 'মাইলোর র্যাবিস টিকার নির্ধারিত তারিখ আগামী পরশু।',
    bodyEn: "Milo's Rabies booster vaccine is due in 2 days.",
    data: { screen: 'health', petId: 'pet-001' },
    channel: 'in_app',
    readAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    isRead: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
];

export default function NotificationsScreen() {
  const { isBangla } = useLocale();
  const { colors, spacing, radius } = useTheme();
  const [items, setItems] = useState<NotificationItem[]>(MOCK_MOBILE_NOTIFICATIONS);
  const [refreshing, setRefreshing] = useState(false);

  const unreadCount = items.filter((i) => !i.isRead).length;

  const handleMarkAsRead = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isRead: true, readAt: new Date().toISOString() } : item
      )
    );
  };

  const handleMarkAllRead = () => {
    setItems((prev) =>
      prev.map((item) => ({ ...item, isRead: true, readAt: new Date().toISOString() }))
    );
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 450);
  }, []);

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {unreadCount > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted }}>
              {isBangla ? 'অপঠিত' : 'Unread'}
            </Text>
            <View
              style={{
                backgroundColor: colors.accent,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: radius.pill,
              }}
            >
              <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '700' }}>
                {unreadCount}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleMarkAllRead}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: spacing.sm,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.accent }}>
              {isBangla ? 'সব পড়ুন' : 'Mark all read'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        ListEmptyComponent={
          <AppStateView
            icon="bell"
            title={isBangla ? 'কোনো বিজ্ঞপ্তি নেই' : 'No notifications'}
            description={
              isBangla
                ? 'নতুন বুকিং, টিকা বা উদ্ধার আপডেট এলে এখানে দেখা যাবে।'
                : 'Booking, vaccine, and rescue updates will appear here.'
            }
          />
        }
        renderItem={({ item }) => {
          const title = isBangla ? item.titleBn : item.titleEn;
          const body = isBangla ? item.bodyBn : item.bodyEn;

          return (
            <AppCard
              onPress={() => !item.isRead && handleMarkAsRead(item.id)}
              style={{
                borderColor: item.isRead ? colors.border : colors.accent,
                opacity: item.isRead ? 0.8 : 1,
                gap: 6,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}
              >
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 }}>
                  {title}
                </Text>
                {!item.isRead ? (
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: colors.accent,
                      marginTop: 4,
                    }}
                  />
                ) : null}
              </View>

              <Text style={{ fontSize: 13.5, color: colors.textMuted, lineHeight: 20 }}>
                {body}
              </Text>

              <Text style={{ fontSize: 11.5, color: colors.textDisabled }}>
                {new Date(item.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </AppCard>
          );
        }}
      />
    </SafeAreaView>
  );
}
