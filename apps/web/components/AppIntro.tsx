'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { PawPrint } from '@pranora/ui';

const STEPS = 6;

/** From the lower left edge up to the middle, left foot and right foot in turn, as in the mobile app. */
const PRINTS = Array.from({ length: STEPS }, (_, i) => {
  const along = i / STEPS;
  const side = i % 2 ? 15 : -15;
  return {
    '--step': i,
    left: `calc(${(50 * along).toFixed(2)}vw + ${(-10 - 20 * along + side * 0.7).toFixed(1)}px)`,
    top: `calc(${(42 + 30 * (1 - along) ** 1.4).toFixed(2)}vh + ${side}px)`,
  } as React.CSSProperties;
});

/**
 * The loading screen of the installed website, the same as in the mobile app.
 * It is in the page from the start and only CSS moves it, so it shows before the code has loaded.
 * APP_INTRO_SCRIPT decides whether it shows; in a normal browser tab it never does.
 */
export function AppIntro() {
  const { t } = useLocale();
  return (
    <button type="button" id="app-intro" className="app-intro" aria-label={t('common:intro.skip')}>
      <span className="app-intro-prints" aria-hidden="true">
        {PRINTS.map((place, i) => (
          <PawPrint
            key={i}
            className="app-intro-print"
            style={place}
            size={30}
            fill="currentColor"
          />
        ))}
      </span>
      <span className="app-intro-words">
        <span className="app-intro-name">{t('common:appName')}</span>
        <span className="app-intro-line">{t('common:intro.line')}</span>
      </span>
      <span className="app-intro-logo" aria-hidden="true">
        <span className="app-intro-disc" />
        <PawPrint className="relative" size={58} fill="currentColor" strokeWidth={1.8} />
      </span>
    </button>
  );
}
