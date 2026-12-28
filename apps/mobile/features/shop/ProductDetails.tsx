import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { LOW_STOCK_AT } from '@pranora/api';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import type { Product } from '@pranora/validation';
import { AppButton } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ProductPhoto, unitPrice } from './common';

interface ProductDetailsProps {
  product: Product;
  shopName: string;
  cartQuantity: number;
  onAddToCart: (product: Product) => void;
}

/** Everything about one product, shown in a sheet that has its name as the title. */
export function ProductDetails({ product, shopName, cartQuantity, onAddToCart }: ProductDetailsProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();

  const description = pickLocale(product as Record<string, unknown>, 'description', locale);
  const price = unitPrice(product);
  const stock =
    product.stock <= 0
      ? t('services:shop.outOfStock')
      : product.stock <= LOW_STOCK_AT
        ? t('services:shop.fewLeft', { count: formatNumber(product.stock, locale) })
        : t('services:shop.inStock');
  const facts = [
    { label: t('services:shop.animal'), value: product.species.map((s) => t(`pets:species.${s}`)).join(', ') },
    { label: t('services:shop.kind'), value: t(`services:shop.category.${product.category}`) },
    { label: t('services:shop.stock'), value: stock },
    ...(shopName ? [{ label: t('services:shop.seller'), value: shopName }] : []),
  ];

  return (
    <View style={{ gap: spacing.md }}>
      <ProductPhoto product={product} width="100%" height={220} />
      {product.images.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {product.images.slice(1).map((image) => (
            <ProductPhoto key={image} product={{ images: [image] }} width={96} height={96} />
          ))}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={{ ...typography.h3, color: colors.accent }}>{formatCurrency(price, locale)}</Text>
        {price < product.price && (
          <Text style={{ ...typography.body, color: colors.textMuted, textDecorationLine: 'line-through' }}>
            {formatCurrency(product.price, locale)}
          </Text>
        )}
      </View>
      {product.requires_prescription && (
        <Text style={{ ...typography.body, color: colors.warning }}>{t('services:shop.needsPrescription')}</Text>
      )}
      {!!description && <Text style={{ ...typography.body, color: colors.text }}>{description}</Text>}
      {facts.map((fact) => (
        <View key={fact.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
          <Text style={{ ...typography.body, color: colors.textMuted }}>{fact.label}</Text>
          <Text style={{ ...typography.body, color: colors.text, flexShrink: 1, textAlign: 'right' }}>{fact.value}</Text>
        </View>
      ))}
      <AppButton
        title={
          cartQuantity > 0
            ? t('services:shop.inCart', { count: formatNumber(cartQuantity, locale) })
            : t('services:shop.addToCart')
        }
        variant={cartQuantity > 0 ? 'outline' : 'primary'}
        disabled={cartQuantity >= product.stock}
        onPress={() => onAddToCart(product)}
        fullWidth
      />
    </View>
  );
}
