import React from 'react';
import { useLocale } from '@pranora/i18n';
import { ProductManager, VendorPage } from '../../../features/dashboard-vendor';

export default function VendorProductsScreen() {
  const { t } = useLocale();
  return (
    <VendorPage
      title={t('dash-work:vendor.products.title')}
      text={t('dash-work:vendor.products.text')}
    >
      {(shop) => <ProductManager shop={shop} />}
    </VendorPage>
  );
}
