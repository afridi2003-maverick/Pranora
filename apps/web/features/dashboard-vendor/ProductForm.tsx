'use client';

import React, { useState } from 'react';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, ConfirmModal, Input, Modal, Textarea } from '@pranora/ui';
import {
  MAX_PRODUCT_PHOTOS,
  ProductCategorySchema,
  ProductInputSchema,
  SpeciesSchema,
  type Product,
  type ProductCategory,
  type ProductInput,
  type Species,
} from '@pranora/validation';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { CheckField } from '../provider/CheckField';
import { PhotoField } from '../provider/PhotoField';
import { SelectField } from '../provider/SelectField';

interface ProductFormProps {
  /** The product to change, or null to add one. */
  product: Product | null;
  canSell: boolean;
  onSave: (input: ProductInput) => Promise<void>;
  onClose: () => void;
}

/** Typed numbers may use Bangla digits. An empty or unreadable one fails validation. */
const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : NaN);

export function ProductForm({ product, canSell, onSave, onClose }: ProductFormProps) {
  const { t, locale } = useLocale();
  const [initial] = useState({
    name_bn: product?.name_bn ?? '',
    name_en: product?.name_en ?? '',
    description_bn: product?.description_bn ?? '',
    description_en: product?.description_en ?? '',
    category: product?.category ?? ('food' as ProductCategory),
    species: product?.species ?? (['dog', 'cat'] as Species[]),
    price: product ? String(product.price) : '',
    sale_price: product?.sale_price == null ? '' : String(product.sale_price),
    stock: product ? String(product.stock) : '',
    images: product?.images ?? [],
    requires_prescription: product?.requires_prescription ?? false,
    is_active: canSell && (product?.is_active ?? true),
  });
  const [values, setValues] = useState(initial);
  const [leaving, setLeaving] = useState(false);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const formRef = useFocusFirstError<HTMLFormElement>(invalid);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));
  const errorFor = (field: string) =>
    invalid.has(field) ? t(`dash-work:vendor.errors.${field}`) : undefined;

  /** A click outside or Escape must not throw away what was typed. */
  function requestClose() {
    if (saving) return;
    if (JSON.stringify(values) === JSON.stringify(initial)) onClose();
    else setLeaving(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = ProductInputSchema.safeParse({
      ...values,
      description_bn: values.description_bn.trim() || null,
      description_en: values.description_en.trim() || null,
      price: toNumber(values.price),
      sale_price: values.sale_price.trim() ? toNumber(values.sale_price) : null,
      stock: toNumber(values.stock),
    });
    if (!result.success) {
      setInvalid(new Set(result.error.issues.map((issue) => String(issue.path[0]))));
      return;
    }
    setInvalid(new Set());
    setFailed(false);
    setSaving(true);
    try {
      await onSave(result.data);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  if (leaving) {
    return (
      <ConfirmModal
        isOpen
        onClose={() => setLeaving(false)}
        onConfirm={onClose}
        title={t('dash-work:vendor.form.discardTitle')}
        message={t('dash-work:vendor.form.discardText')}
        confirmLabel={t('dash-work:vendor.form.discard')}
        cancelLabel={t('dash-work:vendor.form.keepEditing')}
      />
    );
  }

  return (
    <Modal
      isOpen
      onClose={requestClose}
      title={t(`dash-work:vendor.form.${product ? 'editTitle' : 'addTitle'}`)}
    >
      <form ref={formRef} className="space-y-4" noValidate onSubmit={submit}>
        <Input
          label={t('dash-work:vendor.form.nameBn')}
          value={values.name_bn}
          onChange={(e) => set({ name_bn: e.target.value })}
          error={errorFor('name_bn')}
        />
        <Input
          label={t('dash-work:vendor.form.nameEn')}
          value={values.name_en}
          onChange={(e) => set({ name_en: e.target.value })}
          error={errorFor('name_en')}
        />
        <div className="grid sm:grid-cols-3 gap-4">
          <Input
            label={t('dash-work:vendor.form.price')}
            inputMode="decimal"
            value={values.price}
            onChange={(e) => set({ price: e.target.value })}
            error={errorFor('price')}
          />
          <Input
            label={t('dash-work:vendor.form.salePrice')}
            inputMode="decimal"
            value={values.sale_price}
            onChange={(e) => set({ sale_price: e.target.value })}
            error={errorFor('sale_price')}
          />
          <Input
            label={t('dash-work:vendor.form.stock')}
            inputMode="numeric"
            value={values.stock}
            onChange={(e) => set({ stock: e.target.value })}
            error={errorFor('stock')}
          />
        </div>
        <SelectField
          label={t('dash-work:vendor.form.category')}
          value={values.category}
          onChange={(category) => set({ category })}
          options={ProductCategorySchema.options.map((value) => ({
            value,
            label: t(`dash-work:vendor.category.${value}`),
          }))}
        />
        <fieldset
          tabIndex={-1}
          data-invalid={invalid.has('species')}
          aria-describedby={invalid.has('species') ? 'product-species-error' : undefined}
        >
          <legend className="text-sm font-medium text-content-primary">
            {t('dash-work:vendor.form.species')}
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {SpeciesSchema.options.map((species) => (
              <CheckField
                key={species}
                label={t(`pets:species.${species}`)}
                checked={values.species.includes(species)}
                onChange={(checked) =>
                  set({
                    species: checked
                      ? [...values.species, species]
                      : values.species.filter((s) => s !== species),
                  })
                }
              />
            ))}
          </div>
          {invalid.has('species') && (
            <p id="product-species-error" className="text-base text-danger">
              {errorFor('species')}
            </p>
          )}
        </fieldset>
        <Textarea
          label={t('dash-work:vendor.form.descriptionBn')}
          rows={3}
          value={values.description_bn}
          onChange={(e) => set({ description_bn: e.target.value })}
          error={errorFor('description_bn')}
        />
        <Textarea
          label={t('dash-work:vendor.form.descriptionEn')}
          rows={3}
          value={values.description_en}
          onChange={(e) => set({ description_en: e.target.value })}
          error={errorFor('description_en')}
        />

        <PhotoField
          label={t('dash-work:vendor.form.photos', {
            count: formatNumber(MAX_PRODUCT_PHOTOS, locale),
          })}
          photos={values.images}
          max={MAX_PRODUCT_PHOTOS}
          onChange={(images) => set({ images })}
        />
        {invalid.has('images') && <p className="text-base text-danger">{errorFor('images')}</p>}

        <CheckField
          label={t('dash-work:vendor.form.prescription')}
          checked={values.requires_prescription}
          onChange={(requires_prescription) => set({ requires_prescription })}
        />
        {canSell && (
          <CheckField
            label={t('dash-work:vendor.form.onSale')}
            checked={values.is_active}
            onChange={(is_active) => set({ is_active })}
          />
        )}

        {failed && (
          <p role="alert" className="text-base text-danger">
            {t('dash-work:vendor.failed')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={requestClose}>
            {t('dash-work:vendor.form.cancel')}
          </Button>
          <Button type="submit" disabled={saving}>
            {t(`dash-work:vendor.form.${saving ? 'saving' : 'save'}`)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
