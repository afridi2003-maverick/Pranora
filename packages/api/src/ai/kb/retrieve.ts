/**
 * On-device KB retriever (BM25-lite) — AI-P0.
 *
 * Pure, synchronous, zero-dependency, Hermes-safe. Runs identically on web and
 * Expo: reads the bundled generated index and returns the single best Pranora
 * passage for a question, or null when nothing clears the confidence gate (the
 * caller then falls back to the rule-based reply). bn first, en second.
 */

import { KB_INDEX } from './kb-index.generated.ts';
import { tokenize } from './tokenize.ts';
import type { KbLocale, KbPassage } from './types.ts';

// Standard BM25 parameters.
const K1 = 1.5;
const B = 0.75;

// Confidence gate — tuned against Pranora's sample queries (see retrieve.test.ts).
// Require a real lexical overlap, not a single common word.
const MIN_MATCHED_TERMS = 2;
const MIN_SCORE = 2.5;

export interface RetrievalHit {
  passage: KbPassage;
  score: number;
  matchedTerms: number;
}

/**
 * Returns the best-matching passage for `query` in the given locale, or null.
 * A single confident hit is returned; ranking uses BM25 with length
 * normalization so short FAQ answers and long article sections compete fairly.
 */
export function retrieve(query: string, locale: KbLocale): RetrievalHit | null {
  const bucket = KB_INDEX.byLocale[locale];
  if (!bucket || bucket.entries.length === 0) return null;

  const queryTerms = [...new Set(tokenize(query))];
  if (queryTerms.length === 0) return null;

  const { passageCount: N, avgLength } = bucket;

  let best: RetrievalHit | null = null;

  for (const entry of bucket.entries) {
    let score = 0;
    let matched = 0;

    for (const term of queryTerms) {
      const tf = entry.termFreq[term];
      if (!tf) continue;
      matched++;

      const df = bucket.docFreq[term] ?? 1;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const norm = tf + K1 * (1 - B + (B * entry.length) / (avgLength || 1));
      score += idf * ((tf * (K1 + 1)) / norm);
    }

    if (matched === 0) continue;
    if (!best || score > best.score) {
      best = { passage: entry.passage, score, matchedTerms: matched };
    }
  }

  if (!best) return null;
  if (best.matchedTerms < MIN_MATCHED_TERMS || best.score < MIN_SCORE) return null;
  return best;
}
