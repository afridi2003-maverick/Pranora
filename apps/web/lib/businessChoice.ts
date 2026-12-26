/** Which of their businesses a person works with on this device. Row security still decides access. */
export type BusinessKind = 'clinic' | 'shop';

const key = (kind: BusinessKind) => `pranora-business:${kind}`;

export function readBusinessChoice(kind: BusinessKind): string | null {
  try {
    return window.localStorage.getItem(key(kind));
  } catch {
    return null;
  }
}

export function saveBusinessChoice(kind: BusinessKind, id: string): void {
  try {
    window.localStorage.setItem(key(kind), id);
  } catch {
    // Private browsing can refuse storage; the first business stays open
  }
}
