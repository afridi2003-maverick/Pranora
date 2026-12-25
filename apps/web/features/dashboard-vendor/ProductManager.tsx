'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Chip, Input } from '@pranora/ui';
import {
  listShopProducts,
  LOW_STOCK_AT,
  saveShopProduct,
  setProductOnSale,
  type Page,
  type ShopProductQuery,
} from '@pranora/api';
import type { Product, ProductInput } from '@pranora/validation';
import { EmptyState, FilterTabs, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { demoProducts, saveDemoProduct, setDemoProductOnSale } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';
import { ProductForm } from './ProductForm';
import type { VendorPageContext } from './VendorPage';

const FILTERS: NonNullable<ShopProductQuery['show']>[] = ['all', 'onSale', 'hidden', 'lowStock'];

interface ProductManagerProps extends VendorPageContext {
  /** Shows only these products, without the search, the filter and the add button. */
  only?: (typeof FILTERS)[number];
}

export function ProductManager({ shop, version, onChanged, only }: ProductManagerProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const wantedInLink = useSearchParams()?.get('show');
  const [show, setShow] = useState<(typeof FILTERS)[number]>(
    only ?? FILTERS.find((value) => value === wantedInLink) ?? 'all'
  );
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [{ items, hasMore }, , loadState] = useLiveData<Page<Product>>(
    (client) => listShopProducts(client, shop.id, { search, show, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoProducts({ search, show, page }),
      deps: [shop.id, search, show, page, version],
    }
  );

  useStepBack(loadState.status, items.length, page, setPage);

  async function save(input: ProductInput) {
    const current = editing === 'new' ? null : editing;
    if (isLive) await saveShopProduct(supabase, shop.id, input, current?.id);
    else saveDemoProduct(input, current?.id);
    showToast({ type: 'success', message: t('dash-work:common.saved') });
    setEditing(null);
    onChanged();
  }

  async function toggle(product: Product) {
    setBusyId(product.id);
    try {
      if (isLive) await setProductOnSale(supabase, product.id, !product.is_active);
      else setDemoProductOnSale(product.id, !product.is_active);
      showToast({ type: 'success', message: t('dash-work:common.saved') });
      onChanged();
    } catch {
      showToast({ type: 'warning', message: t('dash-work:vendor.failed') });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {!only && (
        <>
          <FilterTabs
            label={t('dash-work:vendor.products.filter')}
            value={show}
            onChange={(value) => {
              setPage(0);
              setShow(value);
            }}
            options={FILTERS.map((value) => ({
              value,
              label: t(`dash-work:vendor.products.filters.${value}`),
            }))}
          />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <form
              role="search"
              className="w-full sm:max-w-sm"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setSearch(typed);
              }}
            >
              <Input
                type="search"
                enterKeyHint="search"
                label={t('dash-work:vendor.products.search')}
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (!e.target.value) {
                    setPage(0);
                    setSearch('');
                  }
                }}
                onBlur={() => {
                  if (typed === search) return;
                  setPage(0);
                  setSearch(typed);
                }}
              />
            </form>
            <Button onClick={() => setEditing('new')}>{t('dash-work:vendor.products.add')}</Button>
          </div>
        </>
      )}

      <LoadGate state={loadState}>
        {items.length === 0 ? (
          <EmptyState
            title={t(
              only ? 'dash-work:vendor.overview.noLowStock' : 'dash-work:vendor.products.empty'
            )}
          />
        ) : (
          <ul className="space-y-3">
            {items.map((product) => (
              <li key={product.id}>
                <RecordCard
                  lead={
                    product.images[0] && (
                      <img
                        src={product.images[0]}
                        alt=""
                        loading="lazy"
                        className="h-16 w-16 shrink-0 rounded-xl object-cover"
                      />
                    )
                  }
                  title={isBangla ? product.name_bn : product.name_en}
                  chip={
                    <>
                      <Chip
                        variant="status"
                        statusType={product.is_active ? 'completed' : 'neutral'}
                        label={t(
                          `dash-work:vendor.products.${product.is_active ? 'onSale' : 'hidden'}`
                        )}
                      />
                      {product.is_active && product.stock <= LOW_STOCK_AT && (
                        <Chip
                          variant="status"
                          statusType="pending"
                          label={t('dash-work:vendor.products.low')}
                        />
                      )}
                    </>
                  }
                  actions={
                    <>
                      <Button variant="secondary" onClick={() => setEditing(product)}>
                        {t('dash-work:vendor.products.edit')}
                      </Button>
                      {(product.is_active || shop.isVerified) && (
                        <Button
                          variant="ghost"
                          disabled={busyId !== null}
                          onClick={() => toggle(product)}
                        >
                          {t(`dash-work:vendor.products.${product.is_active ? 'hide' : 'show'}`)}
                        </Button>
                      )}
                    </>
                  }
                >
                  <p className="text-base font-semibold tabular-nums text-content-primary">
                    {formatCurrency(product.sale_price ?? product.price, locale)}
                    {product.sale_price != null && (
                      <del className="ml-2 font-normal text-content-secondary">
                        {formatCurrency(product.price, locale)}
                      </del>
                    )}
                  </p>
                  <p className="text-sm text-content-secondary">
                    {t(`dash-work:vendor.category.${product.category}`)} ·{' '}
                    {t('dash-work:vendor.products.stock', {
                      count: formatNumber(product.stock, locale),
                    })}
                  </p>
                </RecordCard>
              </li>
            ))}
          </ul>
        )}
        <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {editing && (
        <ProductForm
          product={editing === 'new' ? null : editing}
          canSell={shop.isVerified}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
