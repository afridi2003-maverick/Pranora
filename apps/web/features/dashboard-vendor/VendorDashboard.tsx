'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';
import { getMyShop, getShopOverview, type MyShop, type ShopOverview } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { WorkSection } from '../provider/WorkSection';
import { OrderManager } from './OrderManager';
import { ProductManager } from './ProductManager';
import { SAMPLE_OVERVIEW, SAMPLE_SHOP } from './sampleData';

/**
 * Everything on the vendor dashboard below the page title. It has no shell, h1 or main
 * of its own: the page wraps it in DashboardShell and RoleGate.
 */
export function VendorDashboard() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [shop, , loadState] = useLiveData<MyShop | null>((client) => getMyShop(client, user!.id), {
    empty: null,
    sample: SAMPLE_SHOP,
  });

  return (
    <LoadGate state={loadState}>
      {shop ? (
        <VendorSections shop={shop} />
      ) : (
        <Card className="p-8 text-center space-y-4">
          <p className="text-content-primary">{t('dash-work:vendor.noShop.text')}</p>
          <Link
            href={`/${locale}/provider/onboarding`}
            className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-pill bg-green-600 text-white font-semibold hover:opacity-90"
          >
            {t('dash-work:vendor.noShop.action')}
          </Link>
        </Card>
      )}
    </LoadGate>
  );
}

function VendorSections({ shop }: { shop: MyShop }) {
  const { t, locale } = useLocale();
  const [version, setVersion] = useState(0);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);

  return (
    <div className="space-y-10">
      {!shop.isVerified && (
        <p role="status" className="p-4 rounded-2xl border border-warning-line bg-warning-soft text-warning">
          {t('dash-work:vendor.unverified')}
        </p>
      )}
      <Overview shop={shop} version={version} />
      <WorkSection id="vendor-orders" title={t('dash-work:vendor.orders.title')}>
        <OrderManager shop={shop} onChanged={handleChanged} />
      </WorkSection>
      <WorkSection id="vendor-products" title={t('dash-work:vendor.products.title')}>
        <ProductManager shop={shop} version={version} onChanged={handleChanged} />
      </WorkSection>
      <WorkSection id="vendor-more" title={t('dash-work:vendor.more')}>
        <Link
          href={`/${locale}/provider/payouts`}
          className="flex items-center min-h-[56px] px-5 rounded-2xl border border-stroke-subtle bg-app-card text-content-primary font-semibold hover:bg-app-tinted"
        >
          {t('dash-work:vendor.links.payouts')}
        </Link>
      </WorkSection>
    </div>
  );
}

function Overview({ shop, version }: { shop: MyShop; version: number }) {
  const { t, locale } = useLocale();
  const [overview, , loadState] = useLiveData<ShopOverview | null>(
    (client) => getShopOverview(client, shop.id),
    { empty: null, sample: SAMPLE_OVERVIEW, deps: [shop.id, version] }
  );

  return (
    <LoadGate state={loadState}>
      {overview && (
        <div className="space-y-2">
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Stat label={t('dash-work:vendor.overview.newOrders')} value={formatNumber(overview.newOrders, locale)} />
            <Stat label={t('dash-work:vendor.overview.lowStock')} value={formatNumber(overview.lowStock, locale)} />
            <Stat
              label={t('dash-work:vendor.overview.monthEarnings')}
              value={formatCurrency(overview.monthEarnings, locale)}
            />
          </dl>
          <p className="text-sm text-content-secondary">{t('dash-work:vendor.overview.earningsHint')}</p>
        </div>
      )}
    </LoadGate>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <dt className="text-sm text-content-secondary">{label}</dt>
      <dd className="text-2xl font-bold text-content-primary break-words">{value}</dd>
    </Card>
  );
}
