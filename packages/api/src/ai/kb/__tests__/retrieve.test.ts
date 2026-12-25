import test from 'node:test';
import assert from 'node:assert/strict';
import { retrieve } from '../retrieve.ts';

// ── Recall: real Pranora questions resolve to the right source document ───────

const POSITIVE: Array<{ q: string; locale: 'bn' | 'en'; docId: string }> = [
  { q: 'গরমে আমার বিড়ালের পানিশূন্যতা নিয়ে করণীয় কী', locale: 'bn', docId: 'hot-weather-cat-hydration-care' },
  { q: 'বর্ষায় কুকুরের ত্বকের চুলকানি হচ্ছে', locale: 'bn', docId: 'monsoon-skin-infection-prevention' },
  { q: 'অনলাইন ভেট কল করা যায় কি', locale: 'bn', docId: 'faq-vet-1' },
  { q: 'cat dehydration in hot weather', locale: 'en', docId: 'hot-weather-cat-hydration-care' },
  { q: 'chocolate onion toxic for dogs', locale: 'en', docId: 'toxic-household-items-pet-poisoning' },
  { q: 'stop cat scratching the furniture', locale: 'en', docId: 'cat-scratching-furniture-solutions' },
  { q: 'online vet video call consultation', locale: 'en', docId: 'faq-vet-1' },
];

for (const { q, locale, docId } of POSITIVE) {
  test(`KB retrieve: "${q}" (${locale}) → ${docId}`, () => {
    const hit = retrieve(q, locale);
    assert.ok(hit, 'expected a confident retrieval hit');
    assert.equal(hit!.passage.docId, docId);
    assert.equal(hit!.passage.locale, locale);
    assert.ok(hit!.matchedTerms >= 2);
  });
}

// ── Precision: chit-chat and off-topic questions return null (fall back) ──────

const NEGATIVE: Array<{ q: string; locale: 'bn' | 'en' }> = [
  { q: 'হ্যালো', locale: 'bn' },
  { q: 'ধন্যবাদ', locale: 'bn' },
  { q: 'আকাশ নীল কেন', locale: 'bn' },
  { q: 'hello there', locale: 'en' },
  { q: 'tell me a joke', locale: 'en' },
  { q: 'what is the weather today', locale: 'en' },
  // A real quick-prompt that the rule-based diet handler answers better:
  { q: 'What food is safe for my pet?', locale: 'en' },
];

for (const { q, locale } of NEGATIVE) {
  test(`KB retrieve: "${q}" (${locale}) → null`, () => {
    assert.equal(retrieve(q, locale), null);
  });
}

test('KB retrieve: empty / whitespace query returns null', () => {
  assert.equal(retrieve('', 'bn'), null);
  assert.equal(retrieve('   ', 'en'), null);
});
