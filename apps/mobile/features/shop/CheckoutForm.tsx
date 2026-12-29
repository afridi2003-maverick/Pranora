import React, { useState } from 'react';
import { Text, View } from 'react-native';
import {
  deliveryAddress,
  deliveryArea,
  deliveryFee,
  getDistrictsByDivision,
  getDivisions,
  orderAdvance,
} from '@pranora/api';
import { formatCurrency, formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import {
  bdPhoneRegex,
  GuestEmailSchema,
  normalizeBdPhoneInput,
  type CartItem,
  type CreateShopOrderInput,
  type OnlineMethod,
} from '@pranora/validation';
import { AppButton, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { AmountRow, cartSubtotal } from './common';
import { WalletPicker } from './WalletPicker';

type Step = 'details' | 'payment';
const STEPS: Step[] = ['details', 'payment'];

export interface CheckoutDetails {
  name: string;
  phone: string;
  divisionId: number | null;
  districtId: number | null;
  address: string;
  /** Asked only without an account. */
  email: string;
  notes: string;
}

export type OrderDetails = Omit<CreateShopOrderInput, 'client_ref'>;

interface CheckoutFormProps {
  items: CartItem[];
  details: CheckoutDetails;
  onChange: (details: CheckoutDetails) => void;
  onSubmit: (order: OrderDetails, guestEmail?: string) => void;
  onBack: () => void;
  isGuest: boolean;
  wallet: OnlineMethod;
  onWalletChange: (method: OnlineMethod) => void;
  isSending: boolean;
  /** No advance can be paid then: an account pays everything on delivery, a guest cannot order. */
  isPaymentOff: boolean;
  error?: string;
}

export function CheckoutForm({ items, details, onChange, onSubmit, onBack, isGuest, wallet, onWalletChange, isSending, isPaymentOff, error }: CheckoutFormProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [showProblems, setShowProblems] = useState(false);

  const [step, setStep] = useState<Step>('details');
  const isCashOnly = isPaymentOff && !isGuest;
  const isClosed = isPaymentOff && isGuest;

  const { divisionId, districtId } = details;
  const phone = normalizeBdPhoneInput(toAsciiDigits(details.phone));
  const address = details.address.trim();
  const name = details.name.trim();
  const email = GuestEmailSchema.safeParse(details.email);
  const problems = {
    name: name ? undefined : t('services:shop.guest.nameNeeded'),
    phone: bdPhoneRegex.test(phone) ? undefined : t('common:errors.invalidPhone'),
    district: districtId ? undefined : t('services:shop.districtNeeded'),
    address: address.length >= 5 ? undefined : t('services:shop.addressNeeded'),
    email: !isGuest || email.success ? undefined : t('services:shop.guest.emailNeeded'),
  };
  const shown: Partial<typeof problems> = showProblems ? problems : {};
  const fee = districtId ? deliveryFee(districtId) : 0;
  const subtotal = cartSubtotal(items);
  const heading = { ...typography.h3, color: colors.text };
  const body = { ...typography.body, color: colors.text };
  const nameOf = (item: { nameBn: string; nameEn: string }) => (locale === 'bn' ? item.nameBn : item.nameEn);
  const chips = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } as const;

  const goTo = (next: Step) => {
    setShowProblems(false);
    setStep(next);
  };

  const submit = () => {
    setShowProblems(true);
    const shop = items[0]?.product.provider_id;
    if (!shop || !districtId || Object.values(problems).some(Boolean)) return;
    if (step === 'details') {
      goTo('payment');
      return;
    }
    const order: OrderDetails = {
      provider_id: shop,
      shipping_address: deliveryAddress(address, districtId),
      phone,
      items: items.map((item) => ({ product_id: item.product.id, quantity: item.quantity })),
      payment_method: 'cash',
      delivery_fee: fee,
      // Written the same way as on the web
      notes: [`Customer: ${name}`, details.notes.trim()].filter(Boolean).join(' | ').slice(0, 500),
    };
    onSubmit(order, isGuest ? email.data : undefined);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ ...typography.body, color: colors.textMuted }}>
        {t('services:shop.form.progress', {
          step: formatNumber(STEPS.indexOf(step) + 1, locale),
          total: formatNumber(STEPS.length, locale),
        })}
      </Text>
      <Text accessibilityRole="header" style={heading}>
        {t(`services:shop.form.${step}`)}
      </Text>

      {step === 'details' && (
        <>
          {isGuest && !isClosed && <Text style={body}>{t('services:shop.guest.note')}</Text>}
          <AppTextField
            label={t('services:shop.guest.name')}
            value={details.name}
            onChangeText={(value) => onChange({ ...details, name: value })}
            maxLength={80}
            error={shown.name}
          />
          <AppTextField
            label={t('services:shop.phone')}
            value={details.phone}
            onChangeText={(value) => onChange({ ...details, phone: value })}
            placeholder="017XXXXXXXX"
            keyboardType="phone-pad"
            maxLength={20}
            error={shown.phone}
          />
          <Text style={heading}>{t('services:shop.division')}</Text>
          <View style={chips}>
            {getDivisions().map((item) => (
              <ChoiceChip
                key={item.id}
                label={nameOf(item)}
                isSelected={divisionId === item.id}
                onPress={() => onChange({ ...details, divisionId: item.id, districtId: null })}
              />
            ))}
          </View>
          {!!divisionId && (
            <>
              <Text style={heading}>{t('services:shop.district')}</Text>
              <View style={chips}>
                {getDistrictsByDivision(divisionId).map((item) => (
                  <ChoiceChip
                    key={item.id}
                    label={nameOf(item)}
                    isSelected={districtId === item.id}
                    onPress={() => onChange({ ...details, districtId: item.id })}
                  />
                ))}
              </View>
            </>
          )}
          {!!shown.district && (
            <Text style={{ ...typography.caption, color: colors.emergency }}>{shown.district}</Text>
          )}
          {!!districtId && (
            <Text style={body}>
              {t(`services:shop.areas.${deliveryArea(districtId)}`)} · {t('services:shop.delivery')}{' '}
              {formatCurrency(fee, locale)}
            </Text>
          )}
          <AppTextField
            label={t('services:shop.address')}
            value={details.address}
            onChangeText={(value) => onChange({ ...details, address: value })}
            placeholder={t('services:shop.addressHint')}
            multiline
            maxLength={400}
            error={shown.address}
          />
          {isGuest && (
            <>
              <AppTextField
                label={t('services:shop.guest.email')}
                value={details.email}
                onChangeText={(value) => onChange({ ...details, email: value })}
                placeholder="name@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                maxLength={254}
                error={shown.email}
              />
              <Text style={{ ...typography.body, color: colors.textMuted }}>{t('services:shop.guest.emailWhy')}</Text>
            </>
          )}
        </>
      )}

      {step === 'payment' && !!districtId && (
        <>
          <Text style={body}>
            {t('services:shop.form.deliverTo')}: {name}, {details.phone}, {deliveryAddress(address, districtId)}
          </Text>
          <AppTextField
            label={t('services:shop.notes')}
            value={details.notes}
            onChangeText={(value) => onChange({ ...details, notes: value })}
            maxLength={400}
          />
          <Text style={heading}>{t('services:shop.cash')}</Text>
          <Text style={{ ...typography.body, color: colors.textMuted }}>{t(isCashOnly ? 'services:shop.advance.notNeeded' : 'services:shop.cashOnly')}</Text>
          <AmountRow label={t('services:shop.subtotal')} amount={subtotal} />
          <AmountRow label={t('services:shop.delivery')} amount={fee} />
          <AmountRow label={t('services:shop.total')} amount={subtotal + fee} isTotal />
          {!isCashOnly && (
            <>
              <Text style={heading}>{t('services:shop.advance.title')}</Text>
              <Text style={body}>{t(`services:shop.advance.${deliveryArea(districtId)}`)}</Text>
              <AmountRow label={t('services:shop.advance.now')} amount={orderAdvance(subtotal, fee)} isTotal />
              <AmountRow
                label={t('services:shop.advance.onDelivery')}
                amount={subtotal + fee - orderAdvance(subtotal, fee)}
              />
              <Text style={{ ...typography.body, color: colors.textMuted }}>{t('services:shop.advance.how')}</Text>
              <WalletPicker value={wallet} onChange={onWalletChange} />
            </>
          )}
        </>
      )}
      {isClosed && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.warning }}>
          {t('services:shop.advance.shopOff')}
        </Text>
      )}

      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton
        title={t(step === 'payment' ? 'services:shop.placeOrder' : 'services:shop.form.next')}
        onPress={submit}
        loading={isSending}
        disabled={items.length === 0 || isClosed}
        fullWidth
      />
      <AppButton
        title={t(step === 'details' ? 'services:shop.backToCart' : 'services:shop.form.back')}
        onPress={() => (step === 'details' ? onBack() : goTo('details'))}
        variant="ghost"
        disabled={isSending}
        fullWidth
      />
    </View>
  );
}
