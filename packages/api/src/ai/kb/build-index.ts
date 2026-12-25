/**
 * Pure KB index builder — AI-P0.
 *
 * Shared by the build script (scripts/build-kb.ts) and the sync-check test, so
 * both produce byte-identical results. No side effects, no Node built-ins
 * (a pure-JS FNV-1a hash stands in for crypto) — safe to live under src/.
 * The runtime retriever does NOT import this; it reads the generated index.
 */

import { tokenize, termFrequencies } from './tokenize.ts';
import type {
  KbIndexEntry,
  KbLocale,
  KbLocaleBucket,
  KbPassage,
} from './types.ts';

const LOCALES: KbLocale[] = ['bn', 'en'];

/** Section titles / FAQ questions are strong signals — weight them in the index. */
const TITLE_WEIGHT = 2;

/** Deterministic, dependency-free 32-bit FNV-1a hash (hex). */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Stable fields that define the index content, for hashing. */
function stableShape(p: KbPassage) {
  return {
    id: p.id,
    docId: p.docId,
    kind: p.kind,
    locale: p.locale,
    title: p.title,
    text: p.text,
    category: p.category,
    species: p.species,
    tags: p.tags,
    routeHint: p.routeHint,
    sourceSlug: p.sourceSlug ?? null,
  };
}

export interface BuiltKbIndex {
  sourceHash: string;
  byLocale: Record<KbLocale, KbLocaleBucket>;
}

/**
 * Builds the BM25-ready index from passages. Passages are sorted by id first so
 * the output is stable regardless of input order.
 */
export function buildKbIndex(passages: KbPassage[]): BuiltKbIndex {
  const sorted = [...passages].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );

  const sourceHash = hashString(JSON.stringify(sorted.map(stableShape)));

  const byLocale = {} as Record<KbLocale, KbLocaleBucket>;

  for (const locale of LOCALES) {
    const localePassages = sorted.filter((p) => p.locale === locale);
    const entries: KbIndexEntry[] = [];
    const docFreq: Record<string, number> = {};
    let totalLength = 0;

    for (const passage of localePassages) {
      const titleTokens = tokenize(passage.title);
      const textTokens = tokenize(passage.text);
      const tokens = [...textTokens];
      for (let w = 0; w < TITLE_WEIGHT; w++) tokens.push(...titleTokens);

      const termFreq = termFrequencies(tokens);
      const length = tokens.length;
      totalLength += length;

      for (const term of Object.keys(termFreq)) {
        docFreq[term] = (docFreq[term] ?? 0) + 1;
      }

      entries.push({ passage, termFreq, length });
    }

    byLocale[locale] = {
      entries,
      docFreq,
      passageCount: entries.length,
      avgLength: entries.length > 0 ? totalLength / entries.length : 0,
    };
  }

  return { sourceHash, byLocale };
}
