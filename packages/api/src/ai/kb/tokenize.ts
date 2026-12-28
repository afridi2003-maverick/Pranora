/**
 * Shared tokenizer for the on-device KB — AI-P0.
 *
 * The SAME function must run at build time (to index) and at query time (to
 * retrieve), so indexing and retrieval stay consistent. Pure, no dependencies,
 * Hermes-safe (regex only — no Intl.Segmenter, no Node built-ins).
 *
 * Handles Bangla and English: it keeps Bangla character runs and Latin
 * alphanumerics, lowercases Latin, strips zero-width joiners, and drops a tiny
 * stopword list. No stemming — the corpus is small enough that exact matching
 * plus BM25 is sufficient.
 */

// Deliberately small stoplists: over-filtering hurts recall on a tiny corpus.
// Includes words that are ubiquitous in a pet-care corpus ("pet"/"পোষা"/
// "প্রাণী"), which carry almost no retrieval signal and otherwise let generic
// questions match unrelated FAQ titles.
const BN_STOP = new Set([
  'এ', 'ও', 'এবং', 'জন্য', 'করে', 'করা', 'থেকে', 'সাথে', 'কি', 'কী', 'আর',
  'যে', 'এই', 'তার', 'হয়', 'হবে', 'না', 'এর', 'আপনার', 'আমার', 'একটি',
  'এটি', 'এটা', 'কোনো', 'কোন', 'যা', 'তা', 'সে', 'আমি', 'আপনি',
  'পোষা', 'পোষ্য', 'প্রাণী', 'প্রাণীর',
  // Question words: they made "টাকা ফেরত পাব কীভাবে" match any "কীভাবে পাব" title.
  'কীভাবে', 'কিভাবে', 'পাব', 'চাই', 'কোথায়', 'কোথা', 'কত',
]);

const EN_STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'is', 'are',
  'be', 'with', 'your', 'my', 'how', 'what', 'when', 'should', 'it', 'this',
  'that', 'do', 'does', 'can', 'i', 'you', 'at', 'as', 'by', 'from', 'me',
  'pet', 'pets', 'animal', 'animals',
]);

// Zero-width joiner / non-joiner — common in Bangla text, stripped for matching.
const ZERO_WIDTH = /[\u200c\u200d]/g;

const BANGLA_CHAR = /[\u0980-\u09ff]/;

// Common Bangla case endings / postpositions, longest-first. Stripping these
// folds inflected forms onto a shared stem ("কুকুরের"→"কুকুর", "ত্বকের"→"ত্বক"),
// which matters a lot for a bn-first assistant. Conservative: only applied when
// a stem of at least 3 code units remains.
const BN_SUFFIXES = [
  'গুলোর', 'গুলো', 'গুলি', 'দেরকে', 'দের', 'টিকে', 'টির', 'য়ের', 'ের', 'য়ে',
  'কে', 'তে', 'রা', 'য়', 'র', 'ে',
];

/** Light suffix stemmer; keeps indexing and querying morphology-consistent. */
function stem(token: string): string {
  if (BANGLA_CHAR.test(token)) {
    for (const suffix of BN_SUFFIXES) {
      if (token.length >= suffix.length + 3 && token.endsWith(suffix)) {
        // Again, or "কুকুরের" stops at "কুকুর" while "কুকুর" itself becomes "কুকু"
        return stem(token.slice(0, -suffix.length));
      }
    }
    return token;
  }
  // English: drop a trailing plural "s" (but not "ss").
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

/**
 * Splits text into normalized tokens: Bangla runs (U+0980–U+09FF) and Latin
 * alphanumeric runs, lowercased, de-joined, with 1-char tokens and stopwords
 * removed.
 */
export function tokenize(text: string): string[] {
  // NFC gives one form to letters such as য় that keyboards type in two ways.
  const matches = text.replace(ZERO_WIDTH, '').normalize('NFC').toLowerCase().match(/[\u0980-\u09ff]+|[a-z0-9]+/g);
  if (!matches) return [];

  const out: string[] = [];
  for (const token of matches) {
    if (token.length < 2) continue;
    if (BN_STOP.has(token) || EN_STOP.has(token)) continue;
    const stemmed = stem(token);
    // Re-check stopwords against the stem, so inflected ubiquitous words
    // ("প্রাণীর" → "প্রাণী", "pets" → "pet") are dropped too.
    if (BN_STOP.has(stemmed) || EN_STOP.has(stemmed)) continue;
    out.push(stemmed);
  }
  return out;
}

/** Term frequency map for a passage. */
export function termFrequencies(tokens: string[]): Record<string, number> {
  const tf: Record<string, number> = {};
  for (const t of tokens) tf[t] = (tf[t] ?? 0) + 1;
  return tf;
}
