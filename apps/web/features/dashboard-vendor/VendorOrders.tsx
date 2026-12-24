'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { OrderManager } from './OrderManager';
import { VendorPage } from './VendorPage';

export function VendorOrders() {
  const { t } = useLocale();
  return (
    <VendorPage title={t('dash-work:vendor.orders.title')} text={t('dash-work:vendor.orders.text')}>
      {(context) => <OrderManager {...context} />}
    </VendorPage>
  );
}
