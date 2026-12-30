import React from 'react';
import { useRouter } from 'expo-router';
import { getMyShop, type MyShop } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { BusinessPicker } from '../../components/BusinessPicker';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { readBusinessChoice } from '../../lib/businessChoice';
import { Btn, Card, Notice, Page, Txt } from '../payments/kit';

interface VendorPageProps {
  title: string;
  text: string;
  children: (shop: MyShop) => React.ReactNode;
}

/** Finds the person's pet shop, and says so when it is missing or not verified yet. */
export function VendorPage(props: VendorPageProps) {
  return (
    <BusinessPicker kind="shop">
      <ShopPage {...props} />
    </BusinessPicker>
  );
}

function ShopPage({ title, text, children }: VendorPageProps) {
  const { t } = useLocale();
  const router = useRouter();
  const { user } = useSession();
  const [shop, state] = useLiveData<MyShop | null>(
    async (client) => getMyShop(client, user!.id, await readBusinessChoice('shop')),
    { empty: null, sample: null }
  );

  return (
    <LoadGate state={state}>
      <Page title={title} subtitle={text}>
        {shop ? (
          <>
            {!shop.isVerified && <Notice text={t('dash-work:vendor.unverified')} />}
            {children(shop)}
          </>
        ) : (
          <Card>
            <Txt>{t('dash-work:vendor.noShop.text')}</Txt>
            <Btn
              label={t('dash-work:vendor.noShop.action')}
              onPress={() => router.push('/provider/onboarding' as never)}
            />
          </Card>
        )}
      </Page>
    </LoadGate>
  );
}
