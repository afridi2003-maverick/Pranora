import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import type { ShopName } from '@pranora/api';
import { formatCurrency, formatNumber, pickLocale, useLocale } from '@pranora/i18n';
import {
  ProductCategorySchema,
  SHOP_ANIMALS,
  type CartItem,
  type CreateShopOrderInput,
  type OnlineMethod,
  type Product,
  type ProductCategory,
  type ShopAnimal,
} from '@pranora/validation';
import { AppBottomSheet, AppButton, AppStateView, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';
import { CartView } from './CartView';
import { WalletPicker } from './WalletPicker';
import { CheckoutForm, type CheckoutDetails, type OrderDetails } from './CheckoutForm';
import { AmountRow, cartSubtotal } from './common';
import { ProductCard } from './ProductCard';
import { ProductDetails } from './ProductDetails';

export interface PlacedOrder {
  order_id: string;
  order_code: string;
  total: number;
}

interface ProductListProps {
  products: Product[];
  shops: ShopName[];
  /** The person's own number, to start the form with. */
  phone: string;
  /** Ordering needs an account; looking does not. */
  isGuest: boolean;
  onSignUp: () => void;
  isPaymentOff: boolean;
  onPayAdvance: (orderId: string, method: OnlineMethod) => Promise<void>;
  onPlaceOrder: (order: CreateShopOrderInput) => Promise<{ order?: PlacedOrder; error?: string }>;
  onOpenOrders: () => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** The shop to show when the screen was opened from that shop. */
  focusProviderId?: string;
  focusShopName?: string;
}

/** A visitor's cart, kept while they open an account: this screen starts again after that. */
let waitingCart: Record<string, number> | null = null;

/** Only has to differ between one person's orders, so this does not need secure random numbers. */
function newOrderRef(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

export function ProductList({
  products,
  shops,
  phone,
  isGuest,
  onSignUp,
  isPaymentOff,
  onPayAdvance,
  onPlaceOrder,
  onOpenOrders,
  isRefreshing,
  onRefresh,
  focusProviderId,
  focusShopName,
}: ProductListProps) {
  const { t, locale } = useLocale();
  const { colors, radius, spacing, typography } = useTheme();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [animal, setAnimal] = useState<ShopAnimal | null>(null);
  const [isFocused, setIsFocused] = useState(true);

  const [openId, setOpenId] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>(() => (!isGuest && waitingCart) || {});
  useEffect(() => {
    if (!isGuest) waitingCart = null;
  }, [isGuest]);
  const [step, setStep] = useState<'cart' | 'checkout' | 'done' | null>(null);
  const [typed, setTyped] = useState<CheckoutDetails | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [wallet, setWallet] = useState<OnlineMethod>('bkash');
  const [payFailed, setPayFailed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string>();
  // Sent again unchanged on a retry, so the same order is never placed twice
  const orderRef = useRef<string | null>(null);

  const details = typed ?? { name: '', phone, divisionId: null, districtId: null, address: '', notes: '' };

  // Worked out from the products, so it always has the current price and stock
  const cart: CartItem[] = products.flatMap((product) => {
    const quantity = Math.min(quantities[product.id] ?? 0, product.stock);
    return quantity > 0 ? [{ product, quantity }] : [];
  });
  const openProduct = products.find((product) => product.id === openId);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const shopName = (id: string) => {
    const shop = shops.find((row) => row.id === id);
    return shop ? pickLocale(shop as unknown as Record<string, unknown>, 'name', locale) : '';
  };

  const focusId = isFocused ? focusProviderId : undefined;
  const focusHasProducts = products.some((product) => product.provider_id === focusId);
  const query = search.trim().toLowerCase();
  const visible = products.filter(
    (product) =>
      (!focusHasProducts || product.provider_id === focusId) &&
      (!animal || product.species.includes(animal)) &&
      (!category || product.category === category) &&
      [product.name_bn, product.name_en, product.description_bn, product.description_en].some((text) =>
        (text ?? '').toLowerCase().includes(query)
      )
  );

  const addToCart = (product: Product) => {
    const add = (rest: Record<string, number>) =>
      setQuantities({ ...rest, [product.id]: (rest[product.id] ?? 0) + 1 });
    const other = cart.find((item) => item.product.provider_id !== product.provider_id);
    // What is really in the cart, without products that sold out meanwhile
    const current = Object.fromEntries(cart.map((item) => [item.product.id, item.quantity]));
    if (!other) {
      add(current);
      return;
    }
    const startNewCart = () => {
      orderRef.current = null; // another shop means another order
      add({});
    };
    // An order goes to one shop
    Alert.alert(t('services:shop.otherShopTitle'), t('services:shop.otherShopText'), [
      { text: t('services:shop.keepCart'), style: 'cancel' },
      { text: t('services:shop.newCart'), style: 'destructive', onPress: startNewCart },
    ]);
  };

  const payAdvance = async (order: PlacedOrder) => {
    setPayFailed(false);
    try {
      await onPayAdvance(order.order_id, wallet);
    } catch {
      setPayFailed(true);
    }
  };

  const placeOrder = async (order: OrderDetails) => {
    setError(undefined);
    setIsSending(true);
    const clientRef = (orderRef.current ??= newOrderRef());
    const result = await onPlaceOrder({ ...order, client_ref: clientRef });
    setIsSending(false);
    if (!result.order) {
      setError(result.error ?? t('services:shop.orderFailed'));
      return;
    }
    orderRef.current = null;
    setPlaced(result.order);
    setQuantities({});
    setStep('done');
    if (!isPaymentOff) await payAdvance(result.order);
  };

  const closeSheet = () => {
    if (isSending) return;
    setError(undefined);
    setStep(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={visible}
        keyExtractor={(product) => product.id}
        initialNumToRender={6}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            {!isGuest && (
              <AppButton title={t('services:shop.myOrders')} variant="outline" onPress={onOpenOrders} fullWidth />
            )}
            {!!focusId && (
              <View
                style={{
                  gap: spacing.sm,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: colors.accentSoft,
                }}
              >
                <Text style={{ ...typography.body, color: colors.text }}>
                  {t(focusHasProducts ? 'services:shop.focusOn' : 'services:shop.focusEmpty', {
                    shop: shopName(focusId) || focusShopName || t('services:shop.thisShop'),
                  })}
                </Text>
                {focusHasProducts && (
                  <AppButton title={t('services:shop.allShops')} variant="ghost" onPress={() => setIsFocused(false)} />
                )}
              </View>
            )}
            <AppTextField label={t('services:shop.search')} value={search} onChangeText={setSearch} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              <ChoiceChip label={t('services:shop.allAnimals')} isSelected={!animal} onPress={() => setAnimal(null)} />
              {SHOP_ANIMALS.map((key) => (
                <ChoiceChip
                  key={key}
                  label={t(`pets:species.${key}`)}
                  isSelected={animal === key}
                  onPress={() => setAnimal(key)}
                />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              <ChoiceChip label={t('services:shop.category.all')} isSelected={!category} onPress={() => setCategory(null)} />
              {ProductCategorySchema.options.map((key) => (
                <ChoiceChip
                  key={key}
                  label={t(`services:shop.category.${key}`)}
                  isSelected={category === key}
                  onPress={() => setCategory(key)}
                />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <AppStateView
            icon="shop"
            title={t(products.length ? 'services:shop.noMatch' : 'services:shop.noProducts')}
            description={t(products.length ? 'services:shop.noMatchDesc' : 'services:shop.noProductsDesc')}
          />
        }
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            shopName={shopName(item.provider_id)}
            cartQuantity={cart.find((row) => row.product.id === item.id)?.quantity ?? 0}
            onAddToCart={addToCart}
            onOpen={(product) => setOpenId(product.id)}
          />
        )}
      />

      {cartCount > 0 && (
        <View
          style={{
            padding: spacing.md,
            // Room for the raised emergency button of the bottom bar
            paddingBottom: spacing.xl,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <AppButton
            title={t('services:shop.openCart', {
              count: formatNumber(cartCount, locale),
              total: formatCurrency(cartSubtotal(cart), locale),
            })}
            onPress={() => setStep('cart')}
            fullWidth
          />
        </View>
      )}

      <AppBottomSheet
        visible={!!openProduct}
        onClose={() => setOpenId(null)}
        title={openProduct && pickLocale(openProduct as Record<string, unknown>, 'name', locale)}
      >
        {!!openProduct && (
          <ProductDetails
            product={openProduct}
            shopName={shopName(openProduct.provider_id)}
            cartQuantity={cart.find((row) => row.product.id === openProduct.id)?.quantity ?? 0}
            onAddToCart={addToCart}
          />
        )}
      </AppBottomSheet>

      <AppBottomSheet
        visible={step !== null}
        onClose={closeSheet}
        title={t(`services:shop.steps.${step ?? 'cart'}`)}
      >
        {step === 'cart' && (
          <CartView
            items={cart}
            onChangeQuantity={(id, quantity) => setQuantities({ ...quantities, [id]: quantity })}
            onCheckout={() => {
              if (!isGuest) {
                setStep('checkout');
                return;
              }
              waitingCart = Object.fromEntries(cart.map((item) => [item.product.id, item.quantity]));
              setStep(null);
              onSignUp();
            }}
          />
        )}
        {step === 'checkout' && (
          <CheckoutForm
            items={cart}
            details={details}
            onChange={setTyped}
            onSubmit={(order) => void placeOrder(order)}
            onBack={() => {
              setError(undefined);
              setStep('cart');
            }}
            wallet={wallet}
            onWalletChange={setWallet}
            isPaymentOff={isPaymentOff}
            isSending={isSending}
            error={error}
          />
        )}
        {step === 'done' && !!placed && (
          <View style={{ gap: spacing.md }}>
            <Text style={{ ...typography.body, color: colors.text }}>
              {t('services:shop.placedText', { code: placed.order_code })}
            </Text>
            <AmountRow label={t('services:shop.total')} amount={Number(placed.total)} isTotal />
            <Text style={{ ...typography.body, color: colors.text }}>
              {t(isPaymentOff ? 'services:shop.advance.notNeeded' : 'services:shop.advance.waiting')}
            </Text>
            {payFailed && (
              <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
                {t('services:shop.advance.payFailed')}
              </Text>
            )}
            {!isPaymentOff && (
              <>
                <WalletPicker value={wallet} onChange={setWallet} />
                <AppButton title={t('services:shop.advance.title')} onPress={() => void payAdvance(placed)} fullWidth />
              </>
            )}
            <AppButton
              title={t('services:shop.myOrders')}
              onPress={() => {
                closeSheet();
                onOpenOrders();
              }}
              fullWidth
            />
            <AppButton title={t('services:shop.keepShopping')} onPress={closeSheet} variant="ghost" fullWidth />
          </View>
        )}
      </AppBottomSheet>
    </View>
  );
}
