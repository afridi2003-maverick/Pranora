interface Registered {
  verification: string;
}

/** The shelter an account works with: the approved one, otherwise the newest. Expects the newest first. */
export function pickShelter<T extends Registered>(newestFirst: T[]): T | null {
  return newestFirst.find((shelter) => shelter.verification === 'verified') ?? newestFirst[0] ?? null;
}

/** Only someone without a shelter, or whose papers were refused, fills in the form. */
export function canRegisterShelter(own: Registered | null): boolean {
  return !own || own.verification === 'rejected';
}
