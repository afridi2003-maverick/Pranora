'use client';

import React, { useId, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { DOCUMENT_MAX_BYTES, DOCUMENT_TYPES } from '@pranora/api';
import { FileText, X } from '@pranora/ui';
import { shrinkPhoto } from './readPhoto';

const MAX_FILES = 5;

interface DocumentFieldProps {
  label: string;
  files: File[];
  onChange: (files: File[]) => void;
}

/** Photos are made smaller, which also drops the location stored inside them. */
async function prepare(file: File): Promise<File> {
  if (!DOCUMENT_TYPES[file.type]) throw new Error('Wrong file type');
  const ready = file.type.startsWith('image/') ? await shrinkPhoto(file) : file;
  if (!ready.size || ready.size > DOCUMENT_MAX_BYTES) throw new Error('Wrong file size');
  return ready;
}

/** Picks private papers. They are uploaded only when the form is sent. */
export function DocumentField({ label, files, onChange }: DocumentFieldProps) {
  const { t } = useLocale();
  const id = useId();
  const [failed, setFailed] = useState<string[]>([]);
  const [reading, setReading] = useState(false);

  async function add(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = [...(event.target.files ?? [])].slice(0, MAX_FILES - files.length);
    event.target.value = '';
    setReading(true);
    const results = await Promise.allSettled(picked.map(prepare));
    setFailed(picked.filter((_, i) => results[i]?.status === 'rejected').map((f) => f.name));
    onChange([...files, ...results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))]);
    setReading(false);
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-base font-medium text-content-primary">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={Object.keys(DOCUMENT_TYPES).join(',')}
        multiple
        disabled={reading || files.length >= MAX_FILES}
        onChange={(event) => void add(event)}
        aria-describedby={`${id}-help`}
        className="block w-full min-h-[48px] text-base text-content-secondary file:mr-3 file:min-h-[48px] file:rounded-pill file:border-0 file:bg-app-tinted file:px-4 file:font-semibold file:text-accent"
      />
      <p id={`${id}-help`} className="text-sm text-content-secondary">
        {t('provider:documents.help')}
      </p>
      {failed.map((name, index) => (
        <p key={index} role="alert" className="break-words text-sm text-danger">
          {t('provider:documents.failed', { name })}
        </p>
      ))}
      <ul className="space-y-2">
        {files.map((file, index) => (
          <li
            key={index}
            className="flex items-center gap-3 rounded-xl border border-stroke-subtle pl-3"
          >
            <FileText className="h-5 w-5 flex-shrink-0 text-accent" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-base text-content-primary">
              {file.name}
            </span>
            <button
              type="button"
              aria-label={t('provider:documents.remove', { name: file.name })}
              onClick={() => onChange(files.filter((_, i) => i !== index))}
              className="flex h-12 w-12 flex-shrink-0 items-center justify-center text-content-primary"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
