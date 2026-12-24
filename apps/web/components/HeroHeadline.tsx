'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';

const HEADLINE = {
  bn: ['খামার, ভেট ও দত্তক', 'প্রতিটি প্রাণীর যত্নে প্রাণোরা'],
  en: ['Farm, Vet & Adoption', 'Care for Every Animal'],
} as const;

/** Splits on spaces, never inside a word: Bangla letters must stay joined to shape correctly. */
function Lines({ lines }: { lines: readonly string[] }) {
  let order = 0;
  return (
    <>
      {lines.map((line) => (
        <span key={line} className="block">
          {line.split(' ').map((word, i) => (
            <React.Fragment key={`${word}-${i}`}>
              {i > 0 && ' '}
              <span className="hero-word" style={{ '--word': order++ } as React.CSSProperties}>
                {word}
              </span>
            </React.Fragment>
          ))}
        </span>
      ))}
    </>
  );
}

export function HeroHeadline() {
  const { locale } = useLocale();
  const other = locale === 'bn' ? 'en' : 'bn';

  return (
    <h1 className="hero-title text-white grid">
      {/* The key restarts the entrance when the language changes */}
      <span key={locale} className="[grid-area:1/1] min-w-0">
        <Lines lines={HEADLINE[locale]} />
      </span>
      {/* Invisible copy keeps the space identical in both languages */}
      <span aria-hidden="true" className="[grid-area:1/1] min-w-0 invisible select-none pointer-events-none">
        {HEADLINE[other].map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
    </h1>
  );
}
