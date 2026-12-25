'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { getMyShop, type MyShop } from '@pranora/api';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { readBusinessChoice } from '../../lib/businessChoice';
import { demoWork } from '../../lib/demoWork';

export interface VendorPageContext {
  shop: MyShop;
  /** Goes up when an order or product changes, so every list on the page loads again. */
  version: number;
  onChanged: () => void;
}

interface VendorPageProps {
  title: string;
  text: string;
  children: (context: VendorPageContext) => React.ReactNode;
}

/** Finds the person's pet shop, and says so when it is missing or not verified yet. */
export function VendorPage({ title, text, children }: VendorPageProps) {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [version, setVersion] = useState(0);
  const handleChanged = useCallback(() => setVersion((n) => n + 1), []);
  const [shop, , loadState] = useLiveData<MyShop | null>(
    (client) => getMyShop(client, user!.id, readBusinessChoice('shop')),
    { empty: null, sample: () => demoWork().shop }
  );

  return (
    <>
      <PageHeading title={title} text={text} />
      <LoadGate state={loadState}>
        {shop ? (
          <>
            {!shop.isVerified && (
              <p
                role="status"
                className="p-4 rounded-2xl border border-warning-line bg-warning-soft text-warning"
              >
                {t('dash-work:vendor.unverified')}
              </p>
            )}
            {children({ shop, version, onChanged: handleChanged })}
          </>
        ) : (
          <EmptyState
            title={t('dash-work:vendor.noShop.text')}
            action={
              <Link
                href={`/${locale}/provider/onboarding`}
                className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-pill bg-green-600 text-white font-semibold hover:opacity-90"
              >
                {t('dash-work:vendor.noShop.action')}
              </Link>
            }
          />
        )}
      </LoadGate>
    </>
  );
}
