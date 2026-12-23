'use client';

import React, { useState } from 'react';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip, Input } from '@pranora/ui';
import {
  listShopProducts,
  LOW_STOCK_AT,
  saveShopProduct,
  setProductOnSale,
  type MyShop,
  type Page,
  type ShopProductQuery,
} from '@pranora/api';
import type { Product, ProductInput } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { PagerButtons } from '../provider/PagerButtons';
import { ProductForm } from './ProductForm';
import { sampleProducts } from './sampleData';
import { SelectField } from '../provider/SelectField';

const FILTERS: NonNullable<ShopProductQuery['show']>[] = ['all', 'onSale', 'hidden', 'lowStock'];

interface ProductManagerProps {
  shop: MyShop;
  /** Goes up when stock may have changed elsewhere, so the list loads again. */
  version: number;
  onChanged: () => void;
}

export function ProductManager({ shop, version, onChanged }: ProductManagerProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<(typeof FILTERS)[number]>('all');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const [{ items, hasMore }, setData, loadState] = useLiveData<Page<Product>>(
    (client) => listShopProducts(client, shop.id, { search, show, page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => ({ items: sampleProducts(), hasMore: false }),
      deps: [shop.id, search, show, page, version],
    }
  );

  async function save(input: ProductInput) {
    const current = editing === 'new' ? null : editing;
    if (isLive) {
      await saveShopProduct(supabase, shop.id, input, current?.id);
      onChanged();
    } else {
      const saved: Product = { ...input, id: current?.id ?? crypto.randomUUID(), provider_id: shop.id };
      setData((prev) => ({
        ...prev,
        items: current ? prev.items.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev.items],
      }));
    }
    setEditing(null);
  }

  async function toggle(product: Product) {
    setBusyId(product.id);
    setFailed(false);
    try {
      if (isLive) {
        await setProductOnSale(supabase, product.id, !product.is_active);
        onChanged();
      } else {
        setData((prev) => ({
          ...prev,
          items: prev.items.map((p) => (p.id === product.id ? { ...p, is_active: !p.is_active } : p)),
        }));
      }
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Button size="sm" onClick={() => setEditing('new')}>
        {t('dash-work:vendor.products.add')}
      </Button>
      <div className="grid sm:grid-cols-2 gap-4">
        <form
          role="search"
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
        <SelectField
          label={t('dash-work:vendor.products.filter')}
          value={show}
          onChange={(value) => {
            setPage(0);
            setShow(value);
          }}
          options={FILTERS.map((value) => ({ value, label: t(`dash-work:vendor.products.filters.${value}`) }))}
        />
      </div>

      {failed && (
        <p role="alert" className="p-3 rounded-xl border border-danger-line bg-danger-soft text-danger text-sm">
          {t('dash-work:vendor.failed')}
        </p>
      )}

      <LoadGate state={loadState}>
        {items.length === 0 ? (
          <Card className="p-6 text-center text-content-secondary">{t('dash-work:vendor.products.empty')}</Card>
        ) : (
          <ul className="space-y-3">
            {items.map((product) => (
              <li key={product.id}>
                <Card className="p-4 space-y-3">
                  <div className="flex gap-3">
                    {product.images[0] && (
                      <img
                        src={product.images[0]}
                        alt=""
                        loading="lazy"
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 text-sm">
                      <h3 className="font-bold text-base text-content-primary break-words">
                        {isBangla ? product.name_bn : product.name_en}
                      </h3>
                      <p className="text-content-primary">
                        {formatCurrency(product.sale_price ?? product.price, locale)}
                        {product.sale_price != null && (
                          <del className="ml-2 text-content-secondary">{formatCurrency(product.price, locale)}</del>
                        )}
                      </p>
                      <p className="text-content-secondary">
                        {t(`dash-work:vendor.category.${product.category}`)} ·{' '}
                        {t('dash-work:vendor.products.stock', { count: formatNumber(product.stock, locale) })}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Chip
                        variant="status"
                        statusType={product.is_active ? 'confirmed' : 'neutral'}
                        label={t(`dash-work:vendor.products.${product.is_active ? 'onSale' : 'hidden'}`)}
                      />
                      {product.is_active && product.stock <= LOW_STOCK_AT && (
                        <Chip variant="status" statusType="pending" label={t('dash-work:vendor.products.low')} />
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(product)}>
                      {t('dash-work:vendor.products.edit')}
                    </Button>
                    {(product.is_active || shop.isVerified) && (
                      <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => toggle(product)}>
                        {t(`dash-work:vendor.products.${product.is_active ? 'hide' : 'show'}`)}
                      </Button>
                    )}
                  </div>
                </Card>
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
