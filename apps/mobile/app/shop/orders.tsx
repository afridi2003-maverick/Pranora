import React, { useState } from 'react';
import { Alert, FlatList, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { cancelShopOrder, getMyOrders } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import type { OnlineMethod, ShopOrder } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { OrderHistoryCard } from '../../features/shop';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { openAdvancePayment } from '../../lib/advance-payment';
import { useTheme } from '../../theme/ThemeProvider';

export default function ShopOrdersScreen() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { colors, spacing } = useTheme();
  const { supabase, user } = useSession();
  const [payingId, setPayingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [orders, state] = useLiveData<ShopOrder[]>((client) => getMyOrders(client, user!.id), {
    empty: [],
    sample: [],
  });

  const cancel = async (orderId: string) => {
    setCancellingId(orderId);
    const { error } = await state.save(async (client) => {
      await cancelShopOrder(client, orderId);
    });
    setCancellingId(null);
    if (error) Alert.alert(error);
  };

  const payAdvance = async (orderId: string, method: OnlineMethod) => {
    if (!supabase) return;
    setPayingId(orderId);
    try {
      await openAdvancePayment(supabase, { orderId }, method, locale);
    } catch {
      Alert.alert(t('services:shop.advance.payFailed'));
    } finally {
      setPayingId(null);
    }
  };

  return (
    <LoadGate state={state}>
      <FlatList
        data={orders}
        keyExtractor={(order) => order.id}
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        refreshControl={
          <RefreshControl refreshing={state.refreshing} onRefresh={state.refresh} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          <AppStateView
            icon="shop"
            title={t('dash-consumer:orders.empty')}
            description={t('services:shop.noOrdersDesc')}
            actionTitle={t('services:shop.keepShopping')}
            onAction={() => router.navigate('/shop' as never)}
          />
        }
        renderItem={({ item }) => (
          <OrderHistoryCard
            order={item}
            isCancelling={cancellingId === item.id}
            onCancel={() => void cancel(item.id)}
            isPaying={payingId === item.id}
            onPayAdvance={(method) => void payAdvance(item.id, method)}
          />
        )}
      />
    </LoadGate>
  );
}
