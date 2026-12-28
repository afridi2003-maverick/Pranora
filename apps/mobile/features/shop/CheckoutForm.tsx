import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { formatCurrency, toAsciiDigits, useLocale } from '@pranora/i18n';
import { bdPhoneRegex, normalizeBdPhoneInput, type CartItem, type CreateShopOrderInput } from '@pranora/validation';
import { AppButton, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { AmountRow, cartSubtotal } from './common';

/** The database accepts only these two. */
const DELIVERY_FEES = { dhaka: 60, outside: 120 };
type DeliveryArea = keyof typeof DELIVERY_FEES;

export interface CheckoutDetails {
  phone: string;
  address: string;
  notes: string;
  /** Asked only without an account. */
  name: string;
  /** Not chosen for the person, because it changes the price. */
  area: DeliveryArea | null;
}

export type OrderDetails = Omit<CreateShopOrderInput, 'client_ref'>;

interface CheckoutFormProps {
  items: CartItem[];
  details: CheckoutDetails;
  onChange: (details: CheckoutDetails) => void;
  onSubmit: (order: OrderDetails) => void;
  onBack: () => void;
  isGuest: boolean;
  isSending: boolean;
  error?: string;
}

export function CheckoutForm({ items, details, onChange, onSubmit, onBack, isGuest, isSending, error }: CheckoutFormProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [showProblems, setShowProblems] = useState(false);

  const { area } = details;
  const phone = normalizeBdPhoneInput(toAsciiDigits(details.phone));
  const address = details.address.trim();
  const name = details.name.trim();
  const problems = {
    name: !isGuest || name ? undefined : t('services:shop.guest.nameNeeded'),
    phone: bdPhoneRegex.test(phone) ? undefined : t('common:errors.invalidPhone'),
    address: address.length >= 5 ? undefined : t('services:shop.addressNeeded'),
    area: area ? undefined : t('services:shop.areaNeeded'),
  };
  const shown: Partial<typeof problems> = showProblems ? problems : {};
  const fee = area ? DELIVERY_FEES[area] : null;
  const subtotal = cartSubtotal(items);
  const heading = { ...typography.h3, color: colors.text };

  const submit = () => {
    setShowProblems(true);
    const shop = items[0]?.product.provider_id;
    if (!shop || !area || problems.name || problems.phone || problems.address) return;
    onSubmit({
      provider_id: shop,
      // Written the same way as on the web, for the shop to read
      shipping_address: `${address} (${area === 'dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})`,
      phone,
      items: items.map((item) => ({ product_id: item.product.id, quantity: item.quantity })),
      payment_method: 'cash',
      delivery_fee: DELIVERY_FEES[area],
      // Written the same way as on the web
      notes: [isGuest && `Customer: ${name}`, details.notes.trim()].filter(Boolean).join(' | ').slice(0, 500) || undefined,
    });
  };

  return (
    <View style={{ gap: spacing.md }}>
      {isGuest && (
        <>
          <Text style={{ ...typography.body, color: colors.text }}>{t('services:shop.guest.note')}</Text>
          <AppTextField
            label={t('services:shop.guest.name')}
            value={details.name}
            onChangeText={(value) => onChange({ ...details, name: value })}
            maxLength={80}
            error={shown.name}
          />
        </>
      )}
      <AppTextField
        label={t('services:shop.phone')}
        value={details.phone}
        onChangeText={(value) => onChange({ ...details, phone: value })}
        placeholder="017XXXXXXXX"
        keyboardType="phone-pad"
        maxLength={20}
        error={shown.phone}
      />

      <Text style={heading}>{t('services:shop.area')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {(Object.keys(DELIVERY_FEES) as DeliveryArea[]).map((key) => (
          <ChoiceChip
            key={key}
            label={`${t(`services:shop.areas.${key}`)} · ${formatCurrency(DELIVERY_FEES[key], locale)}`}
            isSelected={area === key}
            onPress={() => onChange({ ...details, area: key })}
          />
        ))}
      </View>
      {!!shown.area && <Text style={{ ...typography.caption, color: colors.emergency }}>{shown.area}</Text>}

      <AppTextField
        label={t('services:shop.address')}
        value={details.address}
        onChangeText={(value) => onChange({ ...details, address: value })}
        placeholder={t('services:shop.addressHint')}
        multiline
        maxLength={400}
        error={shown.address}
      />
      <AppTextField
        label={t('services:shop.notes')}
        value={details.notes}
        onChangeText={(value) => onChange({ ...details, notes: value })}
        maxLength={500}
      />

      <Text style={heading}>{t('services:shop.cash')}</Text>
      <Text style={{ ...typography.body, color: colors.textMuted }}>{t('services:shop.cashOnly')}</Text>

      <AmountRow label={t('services:shop.subtotal')} amount={subtotal} />
      {fee !== null && <AmountRow label={t('services:shop.delivery')} amount={fee} />}
      {fee !== null && <AmountRow label={t('services:shop.total')} amount={subtotal + fee} isTotal />}

      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton
        title={t('services:shop.placeOrder')}
        onPress={submit}
        loading={isSending}
        disabled={items.length === 0}
        fullWidth
      />
      <AppButton title={t('services:shop.backToCart')} onPress={onBack} variant="ghost" disabled={isSending} fullWidth />
    </View>
  );
}
