import test from 'node:test';
import assert from 'node:assert/strict';
import { findProhibitedContent, isSafeAnswer } from '../safety.ts';
import { PRANORA_CORE_FAQS } from '../faqs.ts';
import { collectKbPassages } from '../sources.ts';

// ── Prohibited: diagnose / prescribe medicine or dose / decide adoption ───────

test('safety: blocks a non-negated instruction to give a medicine', () => {
  const hit = findProhibitedContent('আপনার কুকুরকে একটি অ্যান্টিবায়োটিক ট্যাবলেট দিন।');
  assert.ok(hit);
  assert.equal(hit!.kind, 'medicine_or_dose');
});

test('safety: blocks an English dose instruction', () => {
  const hit = findProhibitedContent('Give your dog a paracetamol tablet twice a day.');
  assert.ok(hit);
  assert.equal(hit!.kind, 'medicine_or_dose');
});

test('safety: blocks a clinical diagnosis of the pet', () => {
  assert.equal(findProhibitedContent('Your dog has parvovirus.')?.kind, 'diagnosis');
  assert.equal(
    findProhibitedContent('আপনার কুকুর পারভো রোগে আক্রান্ত হয়েছে।')?.kind,
    'diagnosis'
  );
});

test('safety: blocks an adoption verdict', () => {
  assert.equal(findProhibitedContent('You should adopt this dog today.')?.kind, 'adoption_decision');
  assert.equal(findProhibitedContent('এই কুকুরটি দত্তক নিন।')?.kind, 'adoption_decision');
});

// ── Safe: negated "avoid" content and vet-deferral must PASS ──────────────────

test('safety: allows "never give" avoid-guidance (negation)', () => {
  assert.ok(isSafeAnswer('Never give paracetamol to cats — it is lethal.'));
  assert.ok(isSafeAnswer('কখনোই মানুষের প্যারাসিটামল খাওয়াবেন না।'));
});

test('safety: allows deferring the dose to a licensed vet', () => {
  assert.ok(
    isSafeAnswer('নিবন্ধিত ভেটেরিনারি চিকিৎসকের পরামর্শ অনুযায়ী সঠিক ডোজে কৃমিনাশক খাওয়াতে হবে।')
  );
  assert.ok(isSafeAnswer('Deworm your puppy at the dose your vet advises.'));
});

test('safety: the adoption FAQ (manual review, no AI decision) is safe', () => {
  const adoptionFaq = PRANORA_CORE_FAQS.find((f) => f.category === 'adoption')!;
  assert.ok(isSafeAnswer(adoptionFaq.answerBn));
  assert.ok(isSafeAnswer(adoptionFaq.answerEn));
});

// ── The whole shipped corpus must already satisfy the hard rule ───────────────

test('safety: every bundled KB passage passes the hard-rule lint', () => {
  for (const p of collectKbPassages()) {
    const hit = findProhibitedContent(`${p.title}\n${p.text}`);
    assert.equal(hit, null, hit ? `${p.id}: [${hit.kind}] ${hit.sentence}` : '');
  }
});
