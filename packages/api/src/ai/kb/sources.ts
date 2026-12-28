/**
 * Canonical KB sources → passages — AI-P0.
 *
 * Collects Pranora's own knowledge (care articles + core FAQs) and splits it
 * into retrievable, per-locale passages. This is the INPUT to the build step
 * (scripts/build-kb.ts); the runtime retriever reads the generated index, not
 * this module, so pulling in the article dataset here costs the bundle nothing.
 */

import { MOCK_ARTICLES } from '../../tips/index.ts';
import { PRANORA_CORE_FAQS } from './faqs.ts';
import type { KbLocale, KbPassage, KbRouteHint } from './types.ts';

const LOCALES: KbLocale[] = ['bn', 'en'];

/** Categories where a grounded answer should also route the user to a real vet. */
const VET_ROUTE_CATEGORIES = new Set(['health', 'first_aid']);

/**
 * Splits an article body into passages at `##` headings. The text before the
 * first heading (the lead) becomes passage 0, carrying the article title.
 */
function splitArticleBody(title: string, body: string): Array<{ title: string; text: string }> {
  const lines = body.split('\n');
  const passages: Array<{ title: string; text: string }> = [];
  let currentTitle = title;
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text.length > 0) passages.push({ title: currentTitle, text });
    buffer = [];
  };

  for (const line of lines) {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      flush();
      currentTitle = heading[1]!.trim();
    } else {
      buffer.push(line);
    }
  }
  flush();
  return passages;
}

/** Builds the full set of passages across both locales. */
export function collectKbPassages(): KbPassage[] {
  const passages: KbPassage[] = [];

  // ── Care articles ──────────────────────────────────────────────────────────
  for (const article of MOCK_ARTICLES) {
    const routeHint: KbRouteHint = VET_ROUTE_CATEGORIES.has(article.category) ? 'vet' : 'none';
    for (const locale of LOCALES) {
      const title = locale === 'bn' ? article.title_bn : article.title_en;
      const body = locale === 'bn' ? article.body_bn : article.body_en;
      const sections = splitArticleBody(title, body);
      sections.forEach((section, index) => {
        passages.push({
          id: `${article.slug}#${locale}#${index}`,
          docId: article.slug,
          kind: 'article',
          locale,
          title: section.title,
          text: section.text,
          category: article.category,
          species: article.species ?? ['all'],
          tags: article.tags ?? [],
          routeHint,
          sourceSlug: article.slug,
        });
      });
    }
  }

  // ── Core FAQs ────────────────────────────────────────────────────────────────
  PRANORA_CORE_FAQS.forEach((faq, faqIndex) => {
    const docId = `faq-${faq.category}-${faqIndex}`;
    for (const locale of LOCALES) {
      passages.push({
        id: `${docId}#${locale}#0`,
        docId,
        kind: 'faq',
        locale,
        title: locale === 'bn' ? faq.questionBn : faq.questionEn,
        text: locale === 'bn' ? faq.answerBn : faq.answerEn,
        category: `faq_${faq.category}`,
        species: ['all'],
        tags: [faq.category],
        routeHint: 'none',
      });
    }
  });

  return passages;
}
