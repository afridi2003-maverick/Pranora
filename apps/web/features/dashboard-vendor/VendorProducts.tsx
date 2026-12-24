'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { ProductManager } from './ProductManager';
import { VendorPage } from './VendorPage';

export function VendorProducts() {
  const { t } = useLocale();
  return (
    <VendorPage
      title={t('dash-work:vendor.products.title')}
      text={t('dash-work:vendor.products.text')}
    >
      {(context) => <ProductManager {...context} />}
    </VendorPage>
  );
}
