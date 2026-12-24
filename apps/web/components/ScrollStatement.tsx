'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '@pranora/i18n';

interface ScrollStatementProps {
  textBn: string;
  textEn: string;
}

export function ScrollStatement({ textBn, textEn }: ScrollStatementProps) {
  const { isBangla } = useLocale();
  const text = isBangla ? textBn : textEn;
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeCount, setActiveCount] = useState<number>(0);
  const [useCssScroll, setUseCssScroll] = useState<boolean>(false);

  const words = text.split(' ');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setActiveCount(words.length);
      return;
    }

    const supportsViewTimeline =
      typeof CSS !== 'undefined' &&
      CSS.supports('(animation-timeline: view()) and (animation-range: entry)');

    if (supportsViewTimeline) {
      setUseCssScroll(true);
      return;
    }

    const updateProgress = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.35;
      const raw = (start - rect.top) / (start - end);
      const progress = Math.max(0, Math.min(1, raw));
      setActiveCount(Math.round(progress * words.length));
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [words.length]);

  return (
    <div ref={containerRef} className="max-w-[900px] mx-auto text-center px-4 grid">
      <p className="section-title font-medium tracking-normal [grid-area:1/1] min-w-0">
        {words.map((word, idx) => {
          const isLit = idx < activeCount;
          return (
            <React.Fragment key={`${word}-${idx}`}>
              <span
                className={
                  useCssScroll
                    ? 'statement-word-css inline-block transition-colors duration-300'
                    : `inline-block transition-colors duration-300 ${
                        isLit ? 'text-content-primary' : 'text-content-secondary'
                      }`
                }
                style={
                  useCssScroll
                    ? {
                        animationRange: `entry ${Math.min(15 + idx * 1.5, 45)}% cover ${Math.min(
                          35 + idx * 1.8,
                          72
                        )}%`,
                      }
                    : undefined
                }
              >
                {word}
              </span>
              {idx < words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </p>
      {/* Invisible copy keeps the section the same height in both languages */}
      <p aria-hidden="true" className="section-title font-medium tracking-normal [grid-area:1/1] min-w-0 invisible select-none">
        {isBangla ? textEn : textBn}
      </p>
    </div>
  );
}
