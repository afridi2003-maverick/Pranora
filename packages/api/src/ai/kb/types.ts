/**
 * On-device knowledge base (RAG) shared types — AI-P0.
 *
 * The retriever runs fully on-device (web + Expo), synchronously, with no
 * network and no runtime dependencies. These types are shared by the build
 * step (scripts/build-kb.ts), the generated index, and the runtime retriever.
 */

export type KbLocale = 'bn' | 'en';

export type KbSourceKind = 'article' | 'faq';

/** Whether a grounded answer should also route the user to a real vet/clinic. */
export type KbRouteHint = 'vet' | 'none';

/** A single retrievable passage, in one locale. */
export interface KbPassage {
  /** Stable id: `${docId}#${locale}#${index}`. */
  id: string;
  /** Source document id (article slug or faq id). */
  docId: string;
  kind: KbSourceKind;
  locale: KbLocale;
  /** Section heading or FAQ question. */
  title: string;
  /** Passage body text (authored, triage/education only — never prescriptive). */
  text: string;
  /** Article category, or `faq_<category>`. */
  category: string;
  species: string[];
  tags: string[];
  routeHint: KbRouteHint;
  /** Article slug, so the UI can link to the full tip. */
  sourceSlug?: string;
}

/** One indexed passage with precomputed term frequencies (for BM25). */
export interface KbIndexEntry {
  passage: KbPassage;
  /** term -> count within this passage. */
  termFreq: Record<string, number>;
  /** token count of this passage (for BM25 length normalization). */
  length: number;
}

/** Per-locale corpus statistics plus entries. */
export interface KbLocaleBucket {
  entries: KbIndexEntry[];
  /** term -> number of passages containing it (document frequency). */
  docFreq: Record<string, number>;
  passageCount: number;
  avgLength: number;
}

/** The full bundled index, emitted by the build step. */
export interface KbIndex {
  /** Content hash of the sources; used by the sync-check test. */
  sourceHash: string;
  builtAt: string;
  byLocale: Record<KbLocale, KbLocaleBucket>;
}
