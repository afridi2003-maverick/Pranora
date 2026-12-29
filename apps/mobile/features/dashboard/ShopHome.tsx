import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { getShopOverview, type MyShop, type ShopOverview } from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, AppTileGrid } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { OrderManager, ProductManager, VendorPage } from '../dashboard-vendor';
import { Card, Row, Txt } from '../payments/kit';

/** The shop owner's Home: the numbers, new orders, then products running low. */
export function ShopHome() {
  const { t } = useLocale();
  return (
    <VendorPage title={t('dash-work:vendor.title')} text={t('dash-work:vendor.help')}>
      {(shop) => <Overview shop={shop} />}
    </VendorPage>
  );
}

function Overview({ shop }: { shop: MyShop }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const onChanged = () => setVersion((n) => n + 1);
  const [overview, state] = useLiveData<ShopOverview | null>(
    (client) => getShopOverview(client, shop.id),
    { empty: null, sample: null, deps: [shop.id, version] }
  );
  const open = (route: string) => () => router.push(route as never);
  const text = (key: string) => t(`dash-work:vendor.${key}`);
  const badge = (count?: number) => (count ? formatNumber(count, locale) : undefined);

  return (
    <>
      <AppTileGrid
        items={[
          {
            key: 'orders',
            icon: 'clipboard',
            tone: 'blue',
            title: text('links.orders'),
            badge: badge(overview?.newOrders),
            onPress: open('/dashboard/vendor/orders'),
          },
          {
            key: 'products',
            icon: 'package',
            tone: 'amber',
            title: text('links.products'),
            badge: badge(overview?.lowStock),
            onPress: open('/dashboard/vendor/products'),
          },
          {
            key: 'payouts',
            icon: 'wallet',
            title: text('links.payouts'),
            onPress: open('/provider/payouts'),
          },
          {
            key: 'shop',
            icon: 'shop',
            tone: 'violet',
            title: text('links.shop'),
            onPress: open('/shop'),
          },
        ]}
      />
      <LoadGate state={state}>
        {overview && (
          <Card>
            <Row
              label={text('overview.newOrders')}
              value={formatNumber(overview.newOrders, locale)}
            />
            <Row
              label={text('overview.lowStock')}
              value={formatNumber(overview.lowStock, locale)}
            />
            <Row
              strong
              label={text('overview.monthEarnings')}
              value={formatCurrency(overview.monthEarnings, locale)}
            />
            <Txt size={13} tone="textSecondary">
              {text('overview.earningsHint')}
            </Txt>
          </Card>
        )}
      </LoadGate>
      <AppSection title={text('overview.newOrders')}>
        <OrderManager shop={shop} only="placed" onChanged={onChanged} />
      </AppSection>
      <AppSection title={text('overview.lowStock')}>
        <ProductManager shop={shop} only="lowStock" onChanged={onChanged} />
      </AppSection>
    </>
  );
}
