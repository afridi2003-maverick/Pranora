import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { getShopOverview, type MyShop, type ShopOverview } from '@pranora/api';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { StatGrid } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { AppSection, AppTileGrid } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { OrderManager, ProductManager, VendorPage } from '../dashboard-vendor';
import { Txt } from '../payments/kit';

const NEW_ORDERS = '/dashboard/vendor/orders?status=placed';
const LOW_STOCK = '/dashboard/vendor/products?show=lowStock';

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
  const go = (route: string) => () => router.navigate(route as never);
  const text = (key: string) => t(`dash-work:vendor.${key}`);
  const seeAll = t('dash-work:common.seeAll');

  return (
    <>
      <AppSection title={text('overview.title')}>
        <LoadGate state={state}>
          {overview && (
            <>
              <StatGrid
                stats={[
                  {
                    key: 'orders',
                    icon: 'clipboard',
                    label: text('overview.newOrders'),
                    value: overview.newOrders,
                    route: NEW_ORDERS,
                    tone: overview.newOrders > 0 ? 'warning' : 'default',
                  },
                  {
                    key: 'products',
                    icon: 'package',
                    label: text('overview.lowStock'),
                    value: overview.lowStock,
                    route: LOW_STOCK,
                    tone: overview.lowStock > 0 ? 'warning' : 'default',
                  },
                  {
                    key: 'earnings',
                    icon: 'wallet',
                    wide: true,
                    label: text('overview.monthEarnings'),
                    value: formatCurrency(overview.monthEarnings, locale),
                    route: '/provider/payouts?kind=shop',
                  },
                ]}
              />
              <Txt tone="textSecondary">{text('overview.earningsHint')}</Txt>
            </>
          )}
        </LoadGate>
      </AppSection>
      <AppSection title={text('overview.newOrders')} actionTitle={seeAll} onAction={go(NEW_ORDERS)}>
        <OrderManager shop={shop} only="placed" onChanged={onChanged} />
      </AppSection>
      <AppSection title={text('overview.lowStock')} actionTitle={seeAll} onAction={go(LOW_STOCK)}>
        <ProductManager shop={shop} only="lowStock" onChanged={onChanged} />
      </AppSection>
      <AppSection title={t('dash-core:menu.manage')}>
        <AppTileGrid
          items={[
            {
              key: 'orders',
              icon: 'clipboard',
              title: text('links.orders'),
              onPress: go('/dashboard/vendor/orders'),
            },
            {
              key: 'products',
              icon: 'package',
              title: text('links.products'),
              onPress: go('/dashboard/vendor/products'),
            },
            {
              key: 'payouts',
              icon: 'wallet',
              title: text('links.payouts'),
              onPress: go('/provider/payouts?kind=shop'),
            },
            { key: 'shop', icon: 'shop', title: text('links.shop'), onPress: go('/shop') },
          ]}
        />
      </AppSection>
    </>
  );
}
