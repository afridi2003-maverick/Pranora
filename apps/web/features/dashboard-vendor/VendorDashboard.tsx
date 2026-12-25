'use client';

import React from 'react';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { ClipboardList, Package, Wallet } from '@pranora/ui';
import { getShopOverview, type ShopOverview } from '@pranora/api';
import { DashboardSection, SeeAllLink, StatCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { demoShopOverview } from '../../lib/demoWork';
import { OrderManager } from './OrderManager';
import { ProductManager } from './ProductManager';
import { VendorPage, type VendorPageContext } from './VendorPage';

/** The shop's overview: the numbers in one row, new orders, then products running low. */
export function VendorDashboard() {
  const { t, locale } = useLocale();
  const home = `/${locale}/dashboard/vendor`;
  return (
    <VendorPage title={t('dash-work:vendor.title')} text={t('dash-work:vendor.help')}>
      {(context) => (
        <div className="space-y-8">
          <Totals {...context} />
          <DashboardSection
            title={t('dash-work:vendor.overview.newOrders')}
            action={
              <SeeAllLink
                href={`${home}/orders?status=placed`}
                section={t('dash-work:vendor.overview.newOrders')}
              />
            }
          >
            <OrderManager {...context} only="placed" />
          </DashboardSection>
          <DashboardSection
            title={t('dash-work:vendor.overview.lowStock')}
            action={
              <SeeAllLink
                href={`${home}/products?show=lowStock`}
                section={t('dash-work:vendor.overview.lowStock')}
              />
            }
          >
            <ProductManager {...context} only="lowStock" />
          </DashboardSection>
        </div>
      )}
    </VendorPage>
  );
}

function Totals({ shop, version }: VendorPageContext) {
  const { t, locale } = useLocale();
  const [overview, , loadState] = useLiveData<ShopOverview | null>(
    (client) => getShopOverview(client, shop.id),
    { empty: null, sample: demoShopOverview, deps: [shop.id, version] }
  );
  const home = `/${locale}/dashboard/vendor`;

  return (
    <DashboardSection title={t('dash-work:vendor.overview.title')}>
      <LoadGate state={loadState}>
        {overview && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <StatCard
                label={t('dash-work:vendor.overview.newOrders')}
                value={overview.newOrders}
                icon={ClipboardList}
                href={`${home}/orders?status=placed`}
                tone={overview.newOrders > 0 ? 'warning' : 'default'}
              />
              <StatCard
                label={t('dash-work:vendor.overview.lowStock')}
                value={overview.lowStock}
                icon={Package}
                href={`${home}/products?show=lowStock`}
                tone={overview.lowStock > 0 ? 'warning' : 'default'}
              />
              <div className="col-span-2 md:col-span-1">
                <StatCard
                  label={t('dash-work:vendor.overview.monthEarnings')}
                  value={formatCurrency(overview.monthEarnings, locale)}
                  icon={Wallet}
                  href={`/${locale}/provider/payouts`}
                />
              </div>
            </div>
            <p className="text-sm text-content-secondary">
              {t('dash-work:vendor.overview.earningsHint')}
            </p>
          </div>
        )}
      </LoadGate>
    </DashboardSection>
  );
}
