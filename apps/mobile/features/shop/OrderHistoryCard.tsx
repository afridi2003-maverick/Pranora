import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { awaitsApproval, canCancelOrder, cashDue, needsAdvance } from '@pranora/api';
import { formatCurrency, formatDate, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import type { OnlineMethod, TrackedOrder } from '@pranora/validation';
import { AppButton, AppCard } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { AmountRow } from './common';
import { WalletPicker } from './WalletPicker';

interface OrderHistoryCardProps {
  /** The address is left out when the order was found without signing in. */
  order: TrackedOrder & { shipping_address?: string };
  isCancelling?: boolean;
  /** Without these the order can only be looked at. */
  onCancel?: () => void;
  isPaying?: boolean;
  onPayAdvance?: (method: OnlineMethod) => void;
}

export function OrderHistoryCard({ order, isCancelling, onCancel, isPaying, onPayAdvance }: OrderHistoryCardProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [wallet, setWallet] = useState<OnlineMethod>('bkash');
  const muted = { ...typography.caption, color: colors.textMuted };
  const method = order.payment_method === 'cash' ? 'services:shop.cash' : `booking:payment.${order.payment_method}`;

  const askToCancel = () =>
    Alert.alert(t('services:shop.cancelTitle'), t('services:shop.cancelText', { code: order.code }), [
      { text: t('services:shop.keepOrder'), style: 'cancel' },
      { text: t('services:shop.cancelOrder'), style: 'destructive', onPress: onCancel },
    ]);

  return (
    <AppCard style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
        <Text style={{ ...typography.h3, color: colors.text, flex: 1 }}>{order.code}</Text>
        <Text style={{ ...typography.h3, color: order.status === 'cancelled' ? colors.textMuted : colors.accent }}>
          {t(`dash-consumer:orders.status.${order.status}`)}
        </Text>
      </View>
      <Text style={muted}>{formatDate(order.created_at, locale)}</Text>

      {order.items?.map((item) => (
        <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
          <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>
            {/* A product the shop has taken down can no longer be read */}
            {(item.product && pickLocale(item.product as Record<string, unknown>, 'name', locale)) ||
              t('services:shop.removedProduct')}{' '}
            × {formatNumber(item.quantity, locale)}
          </Text>
          <Text style={{ ...typography.body, color: colors.text }}>
            {formatCurrency(item.unit_price * item.quantity, locale)}
          </Text>
        </View>
      ))}

      <AmountRow label={t('services:shop.delivery')} amount={Number(order.delivery_fee)} />
      <AmountRow label={t('services:shop.total')} amount={Number(order.total)} isTotal />
      {needsAdvance(order) && (
        <>
          <AmountRow label={t('services:shop.advance.now')} amount={Number(order.advance_amount)} />
          <Text style={{ ...typography.body, color: colors.warning }}>{t('services:shop.advance.waiting')}</Text>
          {onPayAdvance && <WalletPicker value={wallet} onChange={setWallet} />}
          {onPayAdvance && <AppButton
            title={t('services:shop.advance.pay', { amount: formatCurrency(Number(order.advance_amount), locale) })}
            loading={isPaying}
            onPress={() => onPayAdvance(wallet)}
          />}
        </>
      )}
      {awaitsApproval(order) && (
        <Text style={{ ...typography.body, color: colors.warning }}>{t('services:shop.advance.approval')}</Text>
      )}
      {!!order.advance_paid_at && (
        <>
          <AmountRow label={t('services:shop.advance.paid')} amount={Number(order.advance_amount)} />
          {order.payment_status === 'pending' && (
            <AmountRow label={t('services:shop.advance.onDelivery')} amount={cashDue(order)} />
          )}
        </>
      )}
      <Text style={muted}>
        {t(method)} · {t(`services:shop.payment.${order.payment_status}`)}
      </Text>
      {!!order.shipping_address && <Text style={muted}>{order.shipping_address}</Text>}

      {onCancel && canCancelOrder(order.status) && (
        <AppButton title={t('services:shop.cancelOrder')} variant="outline" loading={isCancelling} onPress={askToCancel} />
      )}
    </AppCard>
  );
}
