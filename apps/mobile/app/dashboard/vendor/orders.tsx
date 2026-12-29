import React from 'react';
import { useLocale } from '@pranora/i18n';
import { OrderManager, VendorPage } from '../../../features/dashboard-vendor';

export default function VendorOrdersScreen() {
  const { t } = useLocale();
  return (
    <VendorPage title={t('dash-work:vendor.orders.title')} text={t('dash-work:vendor.orders.text')}>
      {(shop) => <OrderManager shop={shop} />}
    </VendorPage>
  );
}
