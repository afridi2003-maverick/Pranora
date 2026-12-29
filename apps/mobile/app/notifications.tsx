import React, { useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
} from '@pranora/api';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { LoadGate } from '../components/LoadGate';
import { useLiveData, type LiveState } from '../hooks/useLiveData';
import { useSession } from '../hooks/useSession';
import { SAMPLE_NOTIFICATIONS } from '../lib/samples';
import { PushSettingsCard } from '../features/notifications/PushSettingsCard';
import { AppCard, AppStateView } from '../components/ui';
import { Btn, Choices } from '../features/payments/kit';

/** Notices about shop orders, and the page each one is about. The same as on the website. */
const ORDER_PAGES: Record<string, string> = {
  order_to_approve: '/dashboard/vendor/orders?status=placed',
  order_waiting: '/shop/orders',
  order_confirmed: '/shop/orders',
};

export default function NotificationsScreen() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const { user } = useSession();
  const { colors, spacing, radius } = useTheme();
  const [items, state] = useLiveData<NotificationItem[]>(
    (client) => listNotifications(client, user!.id, { limit: 50 }),
    { empty: [], sample: SAMPLE_NOTIFICATIONS }
  );

  const unreadCount = items.filter((i) => !i.isRead).length;

  const change = async (action: Parameters<LiveState['save']>[0]) => {
    const { error } = await state.save(action);
    if (error) Alert.alert(error);
  };
  const handleMarkAsRead = (id: string) => change((client) => markNotificationAsRead(client, id));
  const handleDelete = (id: string) => change((client) => deleteNotification(client, id));
  const handleMarkAllRead = () => change((client) => markAllNotificationsAsRead(client, user!.id));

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
                {formatNumber(unreadCount, locale)}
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

      <LoadGate state={state}>
      <FlatList
        data={filter === 'unread' ? items.filter((item) => !item.isRead) : items}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={state.refresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <PushSettingsCard />
            <Choices
              value={filter}
              onChange={setFilter}
              options={[
                { id: 'all', label: t('notifications:all') },
                {
                  id: 'unread',
                  label: t('notifications:unread', { count: formatNumber(unreadCount, locale) }),
                },
              ]}
            />
          </View>
        }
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
          const orderPage = ORDER_PAGES[String(item.data?.type)];
          const title = isBangla ? item.titleBn ?? item.titleEn : item.titleEn ?? item.titleBn;
          const body = isBangla ? item.bodyBn ?? item.bodyEn : item.bodyEn ?? item.bodyBn;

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
                {formatDateTime(item.createdAt, locale)}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {orderPage && (
                  <Btn
                    label={t('dash-work:vendor.orders.fromNotice')}
                    onPress={() => router.push(orderPage as never)}
                  />
                )}
                <Btn
                  kind="secondary"
                  label={t('common:actions.delete')}
                  onPress={() => void handleDelete(item.id)}
                />
              </View>
            </AppCard>
          );
        }}
      />
      </LoadGate>
    </SafeAreaView>
  );
}
