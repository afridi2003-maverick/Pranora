'use client';

import React, { useId, useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { readPhoto } from './readPhoto';

interface PhotoFieldProps {
  label: string;
  /** Addresses of stored photos, or new photos as data URLs. */
  photos: string[];
  max: number;
  onChange: (photos: string[]) => void;
  /** Called when photos start and stop being read, so a form can wait for them. */
  onReading?: (reading: boolean) => void;
}

/** Picks, previews and removes photos. */
export function PhotoField({ label, photos, max, onChange, onReading }: PhotoFieldProps) {
  const { t, locale } = useLocale();
  const id = useId();
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);

  async function add(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, max - photos.length);
    event.target.value = '';
    setFailed(false);
    setReading(true);
    onReading?.(true);
    try {
      onChange([...photos, ...(await Promise.all(files.map(readPhoto)))]);
    } catch {
      setFailed(true);
    } finally {
      setReading(false);
      onReading?.(false);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-content-primary">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={reading || photos.length >= max}
        onChange={add}
        className="block w-full min-h-[48px] text-sm text-content-secondary file:mr-3 file:min-h-[48px] file:px-4 file:rounded-pill file:border-0 file:bg-app-tinted file:text-accent file:font-semibold"
      />
      {failed && (
        <p role="alert" className="text-sm text-danger">
          {t('dash-work:common.photoFailed')}
        </p>
      )}
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((src, index) => {
          const number = formatNumber(index + 1, locale);
          return (
            <li key={index} className="relative aspect-square rounded-xl overflow-hidden border border-stroke-subtle">
              <img
                src={src}
                alt={t('dash-work:common.photoAlt', { number })}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                aria-label={t('dash-work:common.removePhoto', { number })}
                onClick={() => onChange(photos.filter((_, i) => i !== index))}
                className="absolute top-0 right-0 w-12 h-12 rounded-bl-xl bg-app-card text-content-primary text-lg"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
