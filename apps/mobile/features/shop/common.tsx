import React from 'react';
import { Image, Text, View, type DimensionValue } from 'react-native';
import { formatCurrency, useLocale } from '@pranora/i18n';
import type { CartItem, Product } from '@pranora/validation';
import { AppIcon } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';

export const unitPrice = (product: Product) => product.sale_price ?? product.price;

export const cartSubtotal = (items: CartItem[]) =>
  items.reduce((sum, item) => sum + unitPrice(item.product) * item.quantity, 0);

interface ProductPhotoProps {
  product: Pick<Product, 'images'>;
  width: DimensionValue;
  height: number;
}

/** The product's first photo, or a shop icon when it has none. */
export function ProductPhoto({ product, width, height }: ProductPhotoProps) {
  const { colors, radius } = useTheme();
  const uri = product.images?.[0];
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width, height, borderRadius: radius.md, backgroundColor: colors.elevated }}
        resizeMode="cover"
      />
    );
  }
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.accentSoft,
      }}
    >
      <AppIcon name="shop" size={28} color={colors.accent} />
    </View>
  );
}

interface AmountRowProps {
  label: string;
  amount: number;
  isTotal?: boolean;
}

export function AmountRow({ label, amount, isTotal = false }: AmountRowProps) {
  const { locale } = useLocale();
  const { colors, typography } = useTheme();
  const text = isTotal ? typography.h3 : typography.body;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ ...text, color: isTotal ? colors.text : colors.textMuted }}>{label}</Text>
      <Text style={{ ...text, color: isTotal ? colors.accent : colors.text }}>{formatCurrency(amount, locale)}</Text>
    </View>
  );
}
