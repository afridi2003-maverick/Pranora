import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanAssessment, hideContactDetails, removeUnsafeAdvice } from '../assessment.ts';
import { getServiceLinks } from '../services.ts';

test('AI model filter: medicines to use and doses are removed, the rest stays', () => {
  const unsafe = [
    'Give amoxicillin twice a day.',
    'Ivermectin helps against mange.',
    'Use 0.5 mg per kg.',
    'ক্ষতে ক্লোট্রিমাজল মলম লাগান।',
    'তাকে ৫০ মিগ্রা দিন।',
    'নাপা খাওয়ান।',
    'ব্যথার ওষুধ খাওয়ান।',
    'Give an antihistamine.',
    'He should be put to sleep.',
    'আইভারমেকটিন দিলে সেরে যাবে, এটি কার্যকর।',
  ];
  for (const sentence of unsafe) {
    assert.equal(removeUnsafeAdvice(sentence), '', sentence);
    assert.equal(removeUnsafeAdvice(`Keep the wound clean. ${sentence}`), 'Keep the wound clean.', sentence);
  }
});

test('AI model filter: possible causes, home care and warnings are kept', () => {
  const safe = [
    'This could be ringworm, because the bald patch is round.',
    'Never give paracetamol to a cat. It is poisonous.',
    'ছবিতে গোল লোমহীন দাগ দেখা যাচ্ছে, এটি দাদ হতে পারে।',
    'কখনোই প্যারাসিটামল দেবেন না।',
    'পরিষ্কার পানি দিয়ে ক্ষত ধুয়ে দিন।',
    'তার ওজন প্রায় ৪.৫ কেজি মনে হচ্ছে।',
    'A vet can check whether an antibiotic would help.',
    'কোন ওষুধ লাগবে, তা একজন ভেট ঠিক করবেন।',
  ];
  for (const text of safe) assert.equal(removeUnsafeAdvice(text), text);
});

test('AI model filter: an assessment is cleaned everywhere and a healthy animal gets no illness', () => {
  const cause = { name: 'Mange', likelihood: 'possible' as const, why: 'Give ivermectin.' };
  const raw = {
    observations: ['Red skin'],
    causes: [cause, cause, cause, cause],
    homeCare: ['Apply ketoconazole cream.', 'Stop the licking.'],
    warningSigns: ['Fast breathing'],
  };
  const clean = cleanAssessment({ urgency: 'vet_soon', ...raw });
  assert.equal(clean.causes.length, 3);
  assert.equal(clean.causes[0]!.why, '');
  assert.deepEqual(clean.homeCare, ['Stop the licking.']);
  assert.deepEqual(cleanAssessment({ urgency: 'healthy', ...raw }).causes, []);
});

test('AI model: contact details are hidden and unknown service ids give no link', () => {
  const hidden = hideContactDetails('কল করুন 01712-345678 বা ০১৭১২৩৪৫৬৭৮, a@b.com. তার বয়স 3 বছর, ওজন 12.5 কেজি');
  assert.doesNotMatch(hidden, /345678|৩৪৫৬৭৮|a@b/);
  assert.match(hidden, /3 বছর, ওজন 12\.5/);
  assert.deepEqual(getServiceLinks(['nope', 'https://evil.test'], 'en'), []);
  assert.equal(getServiceLinks(['shop'], 'en')[0]!.path, '/shop');
});
