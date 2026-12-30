import AsyncStorage from '@react-native-async-storage/async-storage';

/** Which of their businesses a person works with on this phone. Row security still decides access. */
export type BusinessKind = 'clinic' | 'shop';

const key = (kind: BusinessKind) => `pranora-business:${kind}`;

/** The choice made since the app opened, so a screen never reads the one before it. */
const latest: Partial<Record<BusinessKind, string>> = {};

export async function readBusinessChoice(kind: BusinessKind): Promise<string | null> {
  return latest[kind] ?? (await AsyncStorage.getItem(key(kind)).catch(() => null));
}

export function saveBusinessChoice(kind: BusinessKind, id: string): void {
  latest[kind] = id;
  // Without storage the choice still lasts until the app closes
  void AsyncStorage.setItem(key(kind), id).catch(() => undefined);
}
