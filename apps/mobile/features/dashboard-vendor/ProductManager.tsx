import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  listShopProducts,
  LOW_STOCK_AT,
  saveShopProduct,
  setProductOnSale,
  type MyShop,
  type Page,
} from '@pranora/api';
import { formatCurrency, formatNumber, useLocale } from '@pranora/i18n';
import type { Product, ProductInput } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { Btn, Card, Choices, Notice, StatusTag, Txt } from '../payments/kit';
import { ProductForm } from './ProductForm';

const FILTERS = ['all', 'onSale', 'hidden', 'lowStock'] as const;
type Filter = (typeof FILTERS)[number];

interface ProductManagerProps {
  shop: MyShop;
  /** Shows only these products, without the search, the filter and the add button. */
  only?: Filter;
  onChanged?: () => void;
}

/** The shop's products: add, change, and put on or take off sale. */
export function ProductManager({ shop, only, onChanged }: ProductManagerProps) {
  const { t, locale, isBangla } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:vendor.products.${key}`, params);
  const inLink = useLocalSearchParams().show;
  const [show, setShow] = useState<Filter>(
    only ?? FILTERS.find((value) => value === inLink) ?? 'all'
  );
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [{ items, hasMore }, state] = useLiveData<Page<Product>>(
    (client) => listShopProducts(client, shop.id, { search, show, page }),
    {
      empty: { items: [], hasMore: false },
      sample: { items: [], hasMore: false },
      deps: [shop.id, search, show, page],
    }
  );
  useStepBack(state.status, items.length, page, setPage);

  const startSearch = (value: string) => {
    if (value === search) return;
    setPage(0);
    setSearch(value);
  };

  /** Gives false when it was not saved, so the form keeps what was typed. */
  const save = async (input: ProductInput): Promise<boolean> => {
    const current = editing === 'new' ? undefined : editing?.id;
    const { error } = await state.save((client) =>
      saveShopProduct(client, shop.id, input, current)
    );
    if (error) return false;
    setEditing(null);
    setNotice(t('dash-work:common.saved'));
    onChanged?.();
    return true;
  };

  const toggle = async (product: Product) => {
    setBusy(true);
    const { error } = await state.save((client) =>
      setProductOnSale(client, product.id, !product.is_active)
    );
    setBusy(false);
    setNotice(error ? t('dash-work:vendor.failed') : t('dash-work:common.saved'));
    onChanged?.();
  };

  return (
    <View style={{ gap: 12 }}>
      <Notice text={notice} />
      {!only && (
        <>
          <Btn
            label={text('add')}
            onPress={() => {
              setNotice(null);
              setEditing('new');
            }}
          />
          <AppTextField
            label={text('search')}
            value={typed}
            onChangeText={(value) => {
              setTyped(value);
              if (!value) startSearch('');
            }}
            onEndEditing={() => startSearch(typed)}
            returnKeyType="search"
          />
          <Choices
            value={show}
            onChange={(value) => {
              setPage(0);
              setShow(value);
            }}
            options={FILTERS.map((id) => ({ id, label: text(`filters.${id}`) }))}
          />
        </>
      )}

      <LoadGate state={state}>
        {items.length === 0 && (
          <Card>
            <Txt tone="textSecondary">
              {only ? t('dash-work:vendor.overview.noLowStock') : text('empty')}
            </Txt>
          </Card>
        )}
        {items.map((product) => (
          <Card key={product.id}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {product.images[0] ? (
                <Image
                  source={{ uri: product.images[0] }}
                  style={{ width: 64, height: 64, borderRadius: 12 }}
                />
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Txt size={16} bold>
                  {isBangla ? product.name_bn : product.name_en}
                </Txt>
                <Txt bold tone="accent">
                  {formatCurrency(product.sale_price ?? product.price, locale)}
                </Txt>
                {product.sale_price != null && (
                  <Txt size={13} tone="textSecondary">
                    {`${t('dash-work:vendor.form.price')}: ${formatCurrency(product.price, locale)}`}
                  </Txt>
                )}
                <Txt size={13} tone="textSecondary">
                  {`${t(`dash-work:vendor.category.${product.category}`)} · ${text('stock', {
                    count: formatNumber(product.stock, locale),
                  })}`}
                </Txt>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <StatusTag
                status={product.is_active ? 'verified' : 'draft'}
                label={text(product.is_active ? 'onSale' : 'hidden')}
              />
              {product.is_active && product.stock <= LOW_STOCK_AT && (
                <StatusTag status="rejected" label={text('low')} />
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Btn
                flex
                kind="secondary"
                label={text('edit')}
                onPress={() => {
                  setNotice(null);
                  setEditing(product);
                }}
              />
              {(product.is_active || shop.isVerified) && (
                <Btn
                  flex
                  kind="secondary"
                  label={text(product.is_active ? 'hide' : 'show')}
                  disabled={busy}
                  onPress={() => void toggle(product)}
                />
              )}
            </View>
          </Card>
        ))}
        <Pager page={page} hasMore={hasMore} onChange={setPage} />
      </LoadGate>

      {editing && (
        <ProductForm
          product={editing === 'new' ? null : editing}
          canSell={shop.isVerified}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}
