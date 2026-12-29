import React, { useState } from 'react';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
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
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormSheet } from '../../components/FormSheet';
import { PhotoField } from '../../components/PhotoField';
import { SwitchRow } from '../../components/SwitchRow';
import { AppTextField } from '../../components/ui';
import { photosToSend } from '../../lib/photos';
import { Btn, Choices, Txt } from '../payments/kit';

interface ProductFormProps {
  /** The product to change, or null to add one. */
  product: Product | null;
  canSell: boolean;
  /** Gives false when it was not saved. */
  onSave: (input: ProductInput) => Promise<boolean>;
  onClose: () => void;
}

/** Typed numbers may use Bangla digits. An empty or unreadable one fails validation. */
const toNumber = (text: string) => (text.trim() ? Number(toAsciiDigits(text.trim())) : NaN);

export function ProductForm({ product, canSell, onSave, onClose }: ProductFormProps) {
  const { t, locale } = useLocale();
  const text = (key: string, params?: Record<string, string>) =>
    t(`dash-work:vendor.form.${key}`, params);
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
    requires_prescription: product?.requires_prescription ?? false,
    is_active: canSell && (product?.is_active ?? true),
  });
  const [values, setValues] = useState(initial);
  const [photos, setPhotos] = useState<string[]>(product?.images ?? []);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }));
  const errorFor = (field: string) =>
    invalid.has(field) ? t(`dash-work:vendor.errors.${field}`) : undefined;
  const field = (
    name:
      | 'name_bn'
      | 'name_en'
      | 'description_bn'
      | 'description_en'
      | 'price'
      | 'sale_price'
      | 'stock',
    label: string
  ) => ({
    label: text(label),
    value: values[name],
    onChangeText: (value: string) => set({ [name]: value }),
    error: errorFor(name),
  });

  /** The back button must not throw away what was typed. */
  const requestClose = () => {
    if (isSaving) return;
    const isSame =
      JSON.stringify(values) === JSON.stringify(initial) &&
      JSON.stringify(photos) === JSON.stringify(product?.images ?? []);
    if (isSame) onClose();
    else setIsLeaving(true);
  };

  const submit = async () => {
    setProblem(null);
    let images: string[];
    try {
      images = photosToSend(photos);
    } catch {
      setProblem(t('common:photo.failed'));
      return;
    }
    const result = ProductInputSchema.safeParse({
      ...values,
      images,
      description_bn: values.description_bn.trim() || null,
      description_en: values.description_en.trim() || null,
      price: toNumber(values.price),
      sale_price: values.sale_price.trim() ? toNumber(values.sale_price) : null,
      stock: toNumber(values.stock),
    });
    if (!result.success) {
      const fields = result.error.issues.map((issue) => String(issue.path[0]));
      setInvalid(new Set(fields));
      // The field itself may be far up the form
      setProblem(t(`dash-work:vendor.errors.${fields[0]}`));
      return;
    }
    setInvalid(new Set());
    setIsSaving(true);
    if (await onSave(result.data)) return;
    setProblem(t('dash-work:vendor.failed'));
    setIsSaving(false);
  };

  return (
    <FormSheet title={text(product ? 'editTitle' : 'addTitle')} onClose={requestClose}>
      <AppTextField {...field('name_bn', 'nameBn')} />
      <AppTextField {...field('name_en', 'nameEn')} />
      <AppTextField {...field('price', 'price')} keyboardType="decimal-pad" />
      <AppTextField {...field('sale_price', 'salePrice')} keyboardType="decimal-pad" />
      <AppTextField {...field('stock', 'stock')} keyboardType="number-pad" />

      <Txt bold>{text('category')}</Txt>
      <Choices
        value={values.category}
        onChange={(category) => set({ category })}
        options={ProductCategorySchema.options.map((id) => ({
          id,
          label: t(`dash-work:vendor.category.${id}`),
        }))}
      />
      <Txt bold>{text('species')}</Txt>
      <Choices
        value={values.species}
        onChange={(species) =>
          set({
            species: values.species.includes(species)
              ? values.species.filter((other) => other !== species)
              : [...values.species, species],
          })
        }
        options={SpeciesSchema.options.map((id) => ({ id, label: t(`pets:species.${id}`) }))}
      />
      {invalid.has('species') && <Txt tone="dangerText">{errorFor('species')}</Txt>}

      <AppTextField {...field('description_bn', 'descriptionBn')} multiline />
      <AppTextField {...field('description_en', 'descriptionEn')} multiline />
      <PhotoField
        photos={photos}
        setPhotos={setPhotos}
        onBusy={setIsPreparing}
        disabled={isSaving}
        max={MAX_PRODUCT_PHOTOS}
        hint={text('photos', { count: formatNumber(MAX_PRODUCT_PHOTOS, locale) })}
      />
      <SwitchRow
        label={text('prescription')}
        value={values.requires_prescription}
        onChange={(requires_prescription) => set({ requires_prescription })}
      />
      {canSell && (
        <SwitchRow
          label={text('onSale')}
          value={values.is_active}
          onChange={(is_active) => set({ is_active })}
        />
      )}

      {problem && <Txt tone="dangerText">{problem}</Txt>}
      <Btn
        label={text(isSaving ? 'saving' : 'save')}
        disabled={isSaving || isPreparing}
        onPress={() => void submit()}
      />
      <Btn kind="secondary" label={text('cancel')} disabled={isSaving} onPress={requestClose} />

      {isLeaving && (
        <ConfirmDialog
          danger
          title={text('discardTitle')}
          text={text('discardText')}
          confirmLabel={text('discard')}
          cancelLabel={text('keepEditing')}
          onConfirm={onClose}
          onClose={() => setIsLeaving(false)}
        />
      )}
    </FormSheet>
  );
}
