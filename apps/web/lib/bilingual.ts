/** Picks one language from names stored as "ধানমন্ডি (Dhanmondi)". Other text is returned unchanged. */
export function pickLanguage(text: string, isBangla: boolean): string {
  const match = /^(.*[\u0980-\u09FF].*?)\s*\(([^()\u0980-\u09FF]+)\)$/.exec(text.trim());
  if (!match) return text;
  return isBangla ? match[1]! : match[2]!;
}
