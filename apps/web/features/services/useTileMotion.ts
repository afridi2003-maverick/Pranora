import { useEffect, type RefObject } from 'react';

const TURN_MS = 1800;

/**
 * Motion for the service tiles; globals.css (.tile-*) does the drawing.
 * - Tiles below the screen wait, and arrive when they are scrolled to.
 * - Then one icon at a time makes its small movement, and rests while someone is using the grid.
 * Nothing runs with reduced motion, and tiles stay visible without JavaScript.
 */
export function useTileMotion(gridRef: RefObject<HTMLElement>, count: number) {
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const tiles = Array.from(grid.querySelectorAll<HTMLElement>('.tile-in'));
    const visible = new Set<HTMLElement>();

    const observer = new IntersectionObserver((entries) => {
      let order = 0;
      entries.forEach((entry) => {
        const tile = entry.target as HTMLElement;
        if (!entry.isIntersecting) {
          visible.delete(tile);
          return;
        }
        visible.add(tile);
        if (tile.dataset.wait) {
          tile.style.setProperty('--i', String(order++));
          delete tile.dataset.wait;
        }
      });
    });
    tiles.forEach((tile) => {
      if (tile.getBoundingClientRect().top > window.innerHeight) tile.dataset.wait = 'true';
      observer.observe(tile);
    });

    let last: HTMLElement | undefined;
    const timer = window.setInterval(() => {
      if (last) delete last.dataset.play;
      if (document.hidden || grid.matches(':hover, :focus-within')) return;
      const choices = [...visible].filter((tile) => tile !== last);
      last = choices[Math.floor(Math.random() * choices.length)];
      if (last) last.dataset.play = 'true';
    }, TURN_MS);

    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      tiles.forEach((tile) => {
        delete tile.dataset.wait;
        delete tile.dataset.play;
      });
    };
  }, [gridRef, count]);
}
