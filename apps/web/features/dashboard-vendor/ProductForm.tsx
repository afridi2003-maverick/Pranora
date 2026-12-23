'use client';

import React, { useState } from 'react';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Input, Modal, Textarea } from '@pranora/ui';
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
import { readPhoto } from './readPhoto';
import { SelectField } from './SelectField';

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
  const [values, setValues] = useState({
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
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));
  const errorFor = (field: string) =>
    invalid.has(field) ? t(`dash-work:vendor.errors.${field}`) : undefined;

  async function addPhotos(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    setProblem(null);
    try {
      const added = await Promise.all(files.map(readPhoto));
      setValues((prev) => ({ ...prev, images: [...prev.images, ...added].slice(0, MAX_PRODUCT_PHOTOS) }));
    } catch {
      setProblem('form.photoFailed');
    }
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
    setProblem(null);
    setSaving(true);
    try {
      await onSave(result.data);
    } catch {
      setProblem('failed');
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={t(`dash-work:vendor.form.${product ? 'editTitle' : 'addTitle'}`)}>
      <form className="space-y-4" noValidate onSubmit={submit}>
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
        <fieldset>
          <legend className="text-sm font-medium text-content-primary">{t('dash-work:vendor.form.species')}</legend>
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {SpeciesSchema.options.map((species) => (
              <Check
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
          {invalid.has('species') && <p className="text-sm text-danger">{errorFor('species')}</p>}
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

        <div className="space-y-2">
          <label htmlFor="product-photos" className="text-sm font-medium text-content-primary">
            {t('dash-work:vendor.form.photos', { count: formatNumber(MAX_PRODUCT_PHOTOS, locale) })}
          </label>
          <input
            id="product-photos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={values.images.length >= MAX_PRODUCT_PHOTOS}
            onChange={addPhotos}
            className="block w-full min-h-[48px] text-sm text-content-secondary file:mr-3 file:min-h-[48px] file:px-4 file:rounded-pill file:border-0 file:bg-app-tinted file:text-accent file:font-semibold"
          />
          {invalid.has('images') && <p className="text-sm text-danger">{errorFor('images')}</p>}
          <ul className="grid grid-cols-3 gap-2">
            {values.images.map((src, index) => {
              const number = formatNumber(index + 1, locale);
              return (
                <li key={src} className="relative aspect-square rounded-xl overflow-hidden border border-stroke-subtle">
                  <img
                    src={src}
                    alt={t('dash-work:vendor.form.photoAlt', { number })}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={t('dash-work:vendor.form.removePhoto', { number })}
                    onClick={() => set({ images: values.images.filter((_, i) => i !== index) })}
                    className="absolute top-0 right-0 w-12 h-12 rounded-bl-xl bg-app-card text-content-primary text-lg"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <Check
          label={t('dash-work:vendor.form.prescription')}
          checked={values.requires_prescription}
          onChange={(requires_prescription) => set({ requires_prescription })}
        />
        {canSell && (
          <Check
            label={t('dash-work:vendor.form.onSale')}
            checked={values.is_active}
            onChange={(is_active) => set({ is_active })}
          />
        )}

        {problem && (
          <p role="alert" className="text-sm text-danger">
            {t(`dash-work:vendor.${problem}`)}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t('dash-work:vendor.form.cancel')}
          </Button>
          <Button type="submit" size="sm" disabled={saving}>
            {t(`dash-work:vendor.form.${saving ? 'saving' : 'save'}`)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 min-h-[48px] text-content-primary cursor-pointer">
      <input
        type="checkbox"
        className="w-5 h-5 accent-green-600"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
