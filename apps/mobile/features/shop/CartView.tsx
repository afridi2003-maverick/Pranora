import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import type { CartItem } from '@pranora/validation';
import { AppButton, AppIcon, AppStateView } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { AmountRow, cartSubtotal, ProductPhoto, unitPrice } from './common';

interface CartViewProps {
  items: CartItem[];
  /** A quantity of 0 takes the product out. */
  onChangeQuantity: (productId: string, quantity: number) => void;
  onCheckout: () => void;
}

export function CartView({ items, onChangeQuantity, onCheckout }: CartViewProps) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();

  if (items.length === 0) {
    return (
      <AppStateView icon="shop" title={t('services:shop.cartEmpty')} description={t('services:shop.cartEmptyDesc')} />
    );
  }

  const square = { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' } as const;

  return (
    <View style={{ gap: spacing.md }}>
      {items.map(({ product, quantity }) => {
        const name = pickLocale(product as Record<string, unknown>, 'name', locale);
        const steps = [
          { label: t('services:shop.less', { name }), sign: '−', next: quantity - 1, disabled: quantity <= 1 },
          { label: t('services:shop.more', { name }), sign: '+', next: quantity + 1, disabled: quantity >= product.stock },
        ];
        const [less, more] = steps.map((step) => (
          <Pressable
            key={step.sign}
            onPress={() => onChangeQuantity(product.id, step.next)}
            disabled={step.disabled}
            accessibilityRole="button"
            accessibilityLabel={step.label}
            style={{ ...square, opacity: step.disabled ? 0.4 : 1 }}
          >
            <Text style={{ ...typography.h3, color: colors.text }}>{step.sign}</Text>
          </Pressable>
        ));
        return (
          <View
            key={product.id}
            style={{
              flexDirection: 'row',
              gap: spacing.md,
              paddingBottom: spacing.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <ProductPhoto product={product} width={64} height={64} />
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.h3, color: colors.text }} numberOfLines={2}>
                {name}
              </Text>
              <Text style={{ ...typography.body, color: colors.accent }}>
                {formatCurrency(unitPrice(product) * quantity, locale)}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    borderRadius: radius.md,
                  }}
                >
                  {less}
                  <Text style={{ ...typography.h3, color: colors.text }}>{formatNumber(quantity, locale)}</Text>
                  {more}
                </View>
                <Pressable
                  onPress={() => onChangeQuantity(product.id, 0)}
                  accessibilityRole="button"
                  accessibilityLabel={t('services:shop.remove', { name })}
                  style={square}
                >
                  <AppIcon name="close" size={18} color={colors.emergency} />
                </Pressable>
              </View>
            </View>
          </View>
        );
      })}
      <AmountRow label={t('services:shop.subtotal')} amount={cartSubtotal(items)} isTotal />
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{t('services:shop.deliveryExtra')}</Text>
      <AppButton title={t('services:shop.checkout')} onPress={onCheckout} fullWidth />
    </View>
  );
}
