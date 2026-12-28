import React from 'react';
import { useRouter } from 'expo-router';
import { getMyShop, getShopOverview, type ShopOverview } from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { Btn, Card, Page, Row, Txt } from '../payments/kit';

/** The shop owner's numbers. Orders and products are managed on the website for now. */
export function ShopHome() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { user } = useSession();
  const [overview, state] = useLiveData<ShopOverview | null>(
    async (client) => {
      const shop = await getMyShop(client, user!.id);
      return shop && getShopOverview(client, shop.id);
    },
    { empty: null, sample: { newOrders: 0, lowStock: 0, monthEarnings: 0 } }
  );

  return (
    <LoadGate state={state}>
      <Page title={t('dash-work:vendor.title')} subtitle={t('dash-work:vendor.shopOnWeb')}>
        {overview ? (
          <Card>
            <Row label={t('dash-work:vendor.overview.newOrders')} value={formatNumber(overview.newOrders, locale)} />
            <Row label={t('dash-work:vendor.overview.lowStock')} value={formatNumber(overview.lowStock, locale)} />
            <Row
              strong
              label={t('dash-work:vendor.overview.monthEarnings')}
              value={formatCurrency(overview.monthEarnings, locale)}
            />
          </Card>
        ) : (
          <Card>
            <Txt>{t('dash-work:vendor.noShop.text')}</Txt>
            <Btn
              label={t('dash-work:vendor.noShop.action')}
              onPress={() => router.push('/provider/onboarding' as never)}
            />
          </Card>
        )}
        <Btn
          kind="secondary"
          label={t('dash-work:vendor.links.payouts')}
          onPress={() => router.push('/provider/payouts' as never)}
        />
        <Btn
          kind="secondary"
          label={t('dash-work:vendor.links.shop')}
          onPress={() => router.navigate('/shop' as never)}
        />
      </Page>
    </LoadGate>
  );
}
