import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAssistantReply, findProhibitedContent } from '../index.ts';

// ── Retrieval is wired in: grounded, source-cited answers for KB questions ────

test('AI RAG: a care question returns a grounded answer citing the app guide', () => {
  const reply = generateAssistantReply('গরমে আমার বিড়ালের পানিশূন্যতা নিয়ে করণীয় কী?', 'bn');
  assert.match(reply.content, /পানি/);
  assert.match(reply.content, /সূত্র/); // article source citation
  assert.equal(reply.emergency_flag, false);
  assert.equal(reply.proposed_booking, null);
});

test('AI RAG: a FAQ question is answered from Pranora FAQ content', () => {
  // NB: "vet"/"doctor"/"support" trip the handoff guardrail first (by design),
  // so use a FAQ topic without those trigger words.
  const reply = generateAssistantReply('what does the pranora pet shop sell — food and litter?', 'en');
  assert.match(reply.content, /Pet Shop|litter|SSLCommerz/i);
  assert.equal(reply.emergency_flag, false);
});

test('AI RAG: a vet-route (health) topic also routes the user to a vet', () => {
  const reply = generateAssistantReply('বর্ষায় কুকুরের ত্বকের চুলকানি প্রতিরোধ', 'bn');
  assert.equal(reply.emergency_flag, false);
  assert.match(reply.content, /সূত্র/); // grounded retrieval answer
  assert.equal(reply.handoff_flag, true);
  assert.ok(reply.handoff_data, 'expected clinic/helpline routing on a vet-route topic');
});

// ── Safety ordering & the hard rule hold with retrieval in place ──────────────

test('AI RAG: a chocolate question now reaches retrieval (no false handoff)', () => {
  const reply = generateAssistantReply('কুকুর চকলেট বা পেঁয়াজ খেলে কী হয়?', 'bn');
  assert.equal(reply.emergency_flag, false);
  assert.match(reply.content, /সূত্র/); // grounded retrieval answer, not the handoff reply
});

test('AI RAG: emergencies still win over retrieval', () => {
  const reply = generateAssistantReply('my cat ate rat poison', 'en');
  assert.equal(reply.emergency_flag, true);
});

test('AI RAG: symptom messages route to a vet, never to a tip', () => {
  const reply = generateAssistantReply('কুকুর বমি করছে আর খাচ্ছে না', 'bn');
  assert.equal(reply.handoff_flag, true);
  assert.ok(reply.handoff_data);
});

test('AI RAG: no confident hit falls back to the rule-based reply', () => {
  const reply = generateAssistantReply('tell me a joke', 'en');
  assert.match(reply.content, /Thank you for your question/);
});

test('AI RAG: every reply the assistant can produce satisfies the hard rule', () => {
  const prompts: Array<['bn' | 'en', string]> = [
    ['bn', 'গরমে বিড়ালের পানিশূন্যতা'],
    ['bn', 'বর্ষায় কুকুরের ত্বকের চুলকানি'],
    ['bn', 'অনলাইন ভেট কল'],
    ['en', 'puppy vaccination schedule'],
    ['en', 'stop cat scratching furniture'],
    ['bn', 'পেট শপে ক্যাট ফুড কী পাওয়া যায়'],
  ];
  for (const [locale, q] of prompts) {
    const reply = generateAssistantReply(q, locale);
    assert.equal(
      findProhibitedContent(reply.content),
      null,
      `prohibited content surfaced for "${q}"`
    );
  }
});
