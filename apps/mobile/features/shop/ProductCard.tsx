import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { LOW_STOCK_AT } from '@pranora/api';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import type { Product } from '@pranora/validation';
import { AppButton, AppCard } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ProductPhoto, unitPrice } from './common';

interface ProductCardProps {
  product: Product;
  shopName: string;
  cartQuantity: number;
  onAddToCart: (product: Product) => void;
  onOpen: (product: Product) => void;
}

export function ProductCard({ product, shopName, cartQuantity, onAddToCart, onOpen }: ProductCardProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();

  const description = pickLocale(product as Record<string, unknown>, 'description', locale);
  const price = unitPrice(product);
  const isOut = product.stock <= 0;
  const stock = isOut
    ? t('services:shop.outOfStock')
    : product.stock <= LOW_STOCK_AT
      ? t('services:shop.fewLeft', { count: formatNumber(product.stock, locale) })
      : t('services:shop.inStock');
  const muted = { ...typography.caption, color: colors.textMuted };

  return (
    <AppCard style={{ gap: spacing.sm }}>
      <Pressable accessibilityRole="button" onPress={() => onOpen(product)} style={{ gap: spacing.sm }}>
        <ProductPhoto product={product} width="100%" height={150} />
        <Text style={{ ...typography.h3, color: colors.text }}>
          {pickLocale(product as Record<string, unknown>, 'name', locale)}
        </Text>
        <Text style={muted}>
          {[t(`services:shop.category.${product.category}`), ...product.species.map((s) => t(`pets:species.${s}`))].join(' · ')}
        </Text>
        {!!shopName && <Text style={muted}>{t('services:shop.soldBy', { shop: shopName })}</Text>}
        {!!description && (
          <Text style={{ ...typography.body, color: colors.textMuted }} numberOfLines={3}>
            {description}
          </Text>
        )}
        {product.requires_prescription && (
          <Text style={{ ...typography.caption, color: colors.warning }}>{t('services:shop.needsPrescription')}</Text>
        )}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...typography.h3, color: colors.accent }}>{formatCurrency(price, locale)}</Text>
          {price < product.price && (
            <Text style={{ ...muted, textDecorationLine: 'line-through' }}>{formatCurrency(product.price, locale)}</Text>
          )}
          <Text style={{ ...typography.caption, color: isOut ? colors.warning : colors.textMuted }}>{stock}</Text>
        </View>
        <AppButton
          title={
            cartQuantity > 0
              ? t('services:shop.inCart', { count: formatNumber(cartQuantity, locale) })
              : t('services:shop.addToCart')
          }
          variant={cartQuantity > 0 ? 'outline' : 'primary'}
          disabled={cartQuantity >= product.stock}
          onPress={() => onAddToCart(product)}
        />
      </View>
    </AppCard>
  );
}
