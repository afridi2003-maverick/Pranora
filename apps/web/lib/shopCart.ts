const KEY = 'pranora-shop-cart';
/** Long enough to sign up and find the emailed code. */
const KEEP_FOR = 60 * 60 * 1000;

export type SavedCart = Record<string, number>;

/**
 * Keeps a visitor's cart while they open an account. Not in sessionStorage, which useSession
 * empties for everyone who is signed out.
 */
export function saveCart(quantities: SavedCart): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), quantities }));
  } catch {
    // Storage can be off; the person then fills the cart again
  }
}

/** The kept cart, once. */
export function takeCart(): SavedCart | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    localStorage.removeItem(KEY);
    return saved && Date.now() - saved.at < KEEP_FOR ? saved.quantities : null;
  } catch {
    return null;
  }
}
