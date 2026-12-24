import type { Palette } from './theme';

export type ColorRole = 'background' | 'text' | 'border';

function parse(color: string): [number, number, number, number] | null {
  const hex = color.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b, a = 255] = (full.match(/../g) ?? []).map((pair) => parseInt(pair, 16));
    return [r!, g!, b!, a / 255];
  }
  if (color === 'white') return [255, 255, 255, 1];
  if (color === 'black') return [0, 0, 0, 1];
  const parts = color.match(/^rgba?\(([^)]+)\)$/)?.[1]?.split(/[\s,/]+/).filter(Boolean).map(Number);
  return parts && parts.length >= 3 ? [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1] : null;
}

function hue(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range === 0) return 0;
  const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return Math.round(sector * 60);
}

/** True for a solid strong colour that stays the same in dark theme, so text written for it must stay too. */
export function isKeptSurface(color: string, palette: Palette): boolean {
  const rgba = parse(color);
  return !!rgba && rgba[3] >= 0.9 && toDarkColor(color, 'background', palette) === color;
}

/**
 * Dark-theme counterpart of a colour written for the light design.
 * Light surfaces turn dark and dark text turns light. Strong colours such as buttons, and white text
 * on them, already work on both themes and stay as they are.
 */
export function toDarkColor(color: string, role: ColorRole, palette: Palette): string {
  const rgba = parse(color);
  if (!rgba || rgba[3] === 0) return color;
  const [r, g, b, alpha] = rgba;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 510;
  const chroma = max - min;

  if (role === 'text') {
    if (light > 0.72) return color;
    if (chroma < 45) return light < 0.3 ? palette.text : palette.textSecondary;
    return `hsl(${hue(r, g, b)}, 60%, 70%)`;
  }

  // Thin overlays are meant to sit on photos or strong colours
  if (alpha < 0.5 && role === 'background' && chroma < 14) return color;
  if (light < 0.78) return color;
  if (role === 'border') return chroma < 24 ? palette.borderMedium : `hsla(${hue(r, g, b)}, 45%, 55%, 0.4)`;
  if (chroma >= 14) return `hsla(${hue(r, g, b)}, 45%, 50%, 0.2)`;
  if (light > 0.995) return palette.card;
  return light > 0.97 ? palette.bg : palette.elevated;
}
