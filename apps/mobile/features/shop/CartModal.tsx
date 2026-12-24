import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import type { CartItem } from '@pranora/validation';
import { useTheme } from '../../theme/ThemeProvider';
import { AppBottomSheet, AppButton, AppIcon, AppStateView } from '../../components/ui';

interface CartModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
}

export function CartModal({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartModalProps) {
  const { isBangla, locale } = useLocale();
  const { colors, radius, spacing } = useTheme();

  const subtotal = items.reduce((acc, item) => {
    const price = item.product.sale_price ?? item.product.price;
    return acc + price * item.quantity;
  }, 0);

  const deliveryFee = items.length > 0 ? 60 : 0;
  const total = subtotal + deliveryFee;

  return (
    <AppBottomSheet
      visible={isOpen}
      onClose={onClose}
      title={isBangla ? 'শপিং কার্ট' : 'Shopping Cart'}
    >
      {items.length === 0 ? (
        <AppStateView
          icon="shop"
          title={isBangla ? 'আপনার কার্ট খালি' : 'Your cart is empty'}
          description={
            isBangla
              ? 'পোষা প্রাণীর খাদ্য, ওষুধ বা খেলনা কার্টে যোগ করে অর্ডার করুন।'
              : 'Add pet items to your cart to place an order.'
          }
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {items.map((item) => {
            const prod = item.product;
            const unitPrice = prod.sale_price ?? prod.price;
            const title = isBangla ? prod.name_bn : prod.name_en;

            return (
              <View
                key={prod.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingBottom: spacing.md,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                }}
              >
                <Image
                  source={{
                    uri:
                      prod.images[0] ||
                      'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=500',
                  }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: radius.md,
                    backgroundColor: colors.elevated,
                  }}
                  resizeMode="cover"
                />

                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accent }}>
                    ৳{unitPrice.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
                  </Text>

                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                        borderRadius: radius.sm,
                      }}
                    >
                      <Pressable
                        onPress={() => onUpdateQuantity(prod.id, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                        style={{ minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>-</Text>
                      </Pressable>
                      <Text style={{ paddingHorizontal: 10, fontSize: 13, fontWeight: '700', color: colors.text }}>
                        {item.quantity}
                      </Text>
                      <Pressable
                        onPress={() => onUpdateQuantity(prod.id, item.quantity + 1)}
                        disabled={item.quantity >= prod.stock}
                        style={{ minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>+</Text>
                      </Pressable>
                    </View>

                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                      ৳{(unitPrice * item.quantity).toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
                    </Text>

                    <Pressable
                      onPress={() => onRemoveItem(prod.id)}
                      accessibilityLabel={isBangla ? 'মুছুন' : 'Remove'}
                      style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <AppIcon name="close" size={16} color={colors.emergency} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}

          <View style={{ gap: 6, paddingTop: spacing.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, color: colors.textMuted }}>
                {isBangla ? 'সাবটোটাল' : 'Subtotal'}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
                ৳{subtotal.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, color: colors.textMuted }}>
                {isBangla ? 'ডেলিভারি ফি' : 'Delivery Fee'}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
                ৳{deliveryFee.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingTop: spacing.sm,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>
                {isBangla ? 'সর্বমোট' : 'Total'}
              </Text>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.accent }}>
                ৳{total.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US')}
              </Text>
            </View>
          </View>

          <AppButton
            title={isBangla ? 'অর্ডার করতে এগিয়ে যান' : 'Proceed to Checkout'}
            onPress={onProceedToCheckout}
            variant="primary"
            fullWidth
          />
        </View>
      )}
    </AppBottomSheet>
  );
}
