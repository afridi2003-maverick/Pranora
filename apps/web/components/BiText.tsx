'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';

interface BiTextProps {
  bn: string;
  en: string;
  /** Fill the line and keep the parent's alignment (headings, paragraphs, lists). Default: inline and centred (buttons, chips). */
  block?: boolean;
}

/**
 * Shows the active language while an invisible copy of the other one shares the same grid cell.
 * The cell is always sized for the longer text, so switching language never moves the layout.
 */
export function BiText({ bn, en, block = false }: BiTextProps) {
  const { isBangla } = useLocale();

  return (
    <span className={block ? 'grid' : 'inline-grid text-center'}>
      <span className="[grid-area:1/1] min-w-0">{isBangla ? bn : en}</span>
      <span aria-hidden="true" className="[grid-area:1/1] min-w-0 invisible select-none pointer-events-none">
        {isBangla ? en : bn}
      </span>
    </span>
  );
}
