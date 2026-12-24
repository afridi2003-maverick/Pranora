import { useEffect, type RefObject } from 'react';

/** Header plus the offset of the last pinned card (see .svc-card in globals.css). */
const PIN_SPACE = 136;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Scroll-driven motion for the landing page service cards.
 *
 * Each card gets two CSS variables, and globals.css (.svc-*) does the drawing:
 *   --enter  0 → 1 while the card scrolls into the page
 *   --cover  0 → 1 while the next card slides over it (only when cards pin)
 * `data-shown` is set once, to let the text and chips pop in.
 *
 * Without JavaScript, or with reduced motion, nothing is set and the cards are plain and visible.
 */
export function useServiceStack(listRef: RefObject<HTMLElement>) {
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const slots = Array.from(list.querySelectorAll<HTMLElement>('.svc-slot'));
    const cards = Array.from(list.querySelectorAll<HTMLElement>('.svc-card'));
    const first = cards[0];
    if (!first) return;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const vh = window.innerHeight;
      // A card taller than the screen must scroll normally, or its lower part could never be reached
      const tall = cards.some((card) => card.offsetHeight + PIN_SPACE > vh);
      if (tall !== ('tall' in list.dataset)) {
        if (tall) list.dataset.tall = 'true';
        else delete list.dataset.tall;
      }
      // Read every position first, then write, so scrolling stays smooth
      const pinned = getComputedStyle(first).position === 'sticky';
      const spots = cards.map((card) => ({
        card,
        top: card.getBoundingClientRect().top,
        height: card.offsetHeight,
      }));

      spots.forEach(({ card, top, height }, i) => {
        const next = spots[i + 1];
        const enter = clamp((vh - top) / (vh * 0.6));
        const cover = pinned && next ? clamp(1 - (next.top - top) / height) : 0;
        card.style.setProperty('--enter', enter.toFixed(3));
        card.style.setProperty('--cover', cover.toFixed(3));
        if (enter > 0.45) card.dataset.shown = 'true';
      });
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    // A pinned card can sit under later ones: bring it back when the keyboard reaches a link in it
    const onFocus = (event: FocusEvent) => {
      const index = cards.findIndex((card) => card.contains(event.target as Node));
      const card = cards[index];
      const slot = slots[index];
      if (!card || !slot || Number(card.style.getPropertyValue('--cover')) < 0.05) return;
      const pinTop = parseFloat(getComputedStyle(card).top) || 0;
      window.scrollTo({ top: slot.getBoundingClientRect().top + window.scrollY - pinTop });
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      list.removeEventListener('focusin', onFocus);
      delete list.dataset.motion;
      delete list.dataset.tall;
      cards.forEach((card) => {
        card.style.removeProperty('--enter');
        card.style.removeProperty('--cover');
      });
    };

    const start = () => {
      stop();
      if (reduced.matches) return;
      list.dataset.motion = 'on';
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule, { passive: true });
      list.addEventListener('focusin', onFocus);
      draw();
    };

    start();
    reduced.addEventListener('change', start);
    return () => {
      reduced.removeEventListener('change', start);
      stop();
    };
  }, [listRef]);
}
