import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { answerServiceQuestion, findProhibitedContent, generateAssistantReply, listServiceAnswers } from '../index.ts';

const TOPIC_QUESTIONS: Array<[string, 'bn' | 'en', string]> = [
  ['overview', 'bn', 'প্রাণোরা কী কী সেবা দেয়?'],
  ['overview', 'en', 'What services does Pranora have?'],
  ['pet-taxi', 'bn', 'পেট ট্যাক্সি কীভাবে বুক করব?'],
  ['pet-taxi', 'bn', 'pet taxi lagbe'],
  ['grooming', 'bn', 'গ্রুমিং সার্ভিস আছে?'],
  ['grooming', 'en', 'book a groomer'],
  ['boarding', 'bn', 'বোর্ডিং এ বিড়াল রাখতে চাই'],
  ['home-visit', 'bn', 'ডাক্তার কি বাসায় আসবে?'],
  ['online-consult', 'bn', 'অনলাইনে ভিডিও কলে ডাক্তার দেখাতে চাই'],
  ['sitting', 'bn', 'পেট সিটার লাগবে'],
  ['training', 'en', 'dog training'],
  ['lost-found', 'bn', 'কুকুর হারিয়ে গেছে'],
  ['lost-found', 'bn', 'amar kukur hariye geche'],
  ['adoption', 'bn', 'biral dottok nite chai'],
  ['adoption', 'en', 'I want to adopt a rescue dog'],
  ['cancel', 'bn', 'বুকিং বাতিল করব কীভাবে?'],
  ['refund', 'bn', 'টাকা ফেরত পাব কীভাবে?'],
  ['payment', 'bn', 'বিকাশে পেমেন্ট করা যায়?'],
  ['order-status', 'en', 'where is my order'],
  ['delivery', 'bn', 'ডেলিভারি চার্জ কত?'],
  ['join-provider', 'bn', 'আমি ভেট, কীভাবে যোগ দেব?'],
  ['livestock', 'bn', 'গরুর টিকা কোথায় পাব'],
  ['reminders', 'bn', 'টিকার রিমাইন্ডার কীভাবে সেট করব'],
  ['shop', 'bn', 'কাটাবনে পেট শপ আছে?'],
  ['find-clinic', 'en', 'nearest clinic'],
];

for (const [id, locale, question] of TOPIC_QUESTIONS) {
  test(`AI services: "${question}" is about ${id}`, () => {
    const answer = answerServiceQuestion(question, locale);
    assert.equal(answer?.id, id);
    const reply = generateAssistantReply(question, locale, null, null, true);
    assert.equal(reply.emergency_flag, false);
    assert.equal(reply.content, answer?.content);
    assert.deepEqual(reply.links, answer?.links);
  });
}

const NOT_SERVICE_QUESTIONS = [
  'আমার বিড়ালের ওজন হারিয়ে যাচ্ছে',
  'my cat lost weight',
  'How often should I groom and bathe my pet?',
  'can my dog eat cow meat',
  'গরুর মাংস কি কুকুরকে দেওয়া যায়?',
  'How do I stop litter training accidents',
];
for (const question of NOT_SERVICE_QUESTIONS) {
  test(`AI services: "${question}" is a care question`, () => {
    assert.equal(answerServiceQuestion(question, 'bn'), null);
  });
}

const EMERGENCIES = [
  'biral bish kheyeche',
  'kukurer rokto porche',
  'shash kosto hocche',
  "my dog can't breathe",
  'dog was hit by a car',
  'আমার বিড়াল আহত',
  'নখ কাটার সময় রক্ত বের হচ্ছে',
  // য় and ড় typed as single characters
  'বিড়াল পড়ে গেছে'.normalize('NFC').replace(/\u09a1\u09bc/g, '\u09dc'),
];
for (const question of EMERGENCIES) {
  test(`AI services: "${question}" is an emergency`, () => {
    const reply = generateAssistantReply(question, 'bn', null, null, true);
    assert.equal(reply.emergency_flag, true);
  });
}

test('AI services: an injured street animal gets emergency help and the rescue report', () => {
  const reply = generateAssistantReply('রাস্তায় আহত কুকুর দেখেছি, উদ্ধার করুন', 'bn', null, null, true);
  assert.equal(reply.emergency_flag, true);
  assert.deepEqual(reply.links?.map((l) => l.path), ['/rescue/report']);
});

test('AI services: Katabon and nail trimming are not emergencies', () => {
  for (const q of ['কাটাবনে পেট শপ আছে?', 'বিড়ালের নখ কাটা কি দরকার?']) {
    assert.equal(generateAssistantReply(q, 'bn').emergency_flag, false, q);
  }
});

test('AI services: symptoms and medicine come before a service answer', () => {
  const sick = generateAssistantReply('কুকুর বমি করছে, পেট শপ থেকে কী কিনব?', 'bn', null, null, true);
  assert.equal(sick.handoff_data?.reason, 'uncertain');
  const banglish = generateAssistantReply('kukur khacche na', 'bn', null, null, true);
  assert.equal(banglish.handoff_data?.reason, 'uncertain');
  const medicine = generateAssistantReply('ওষুধ কোথায় কিনব?', 'bn', null, null, true);
  assert.equal(medicine.handoff_data?.reason, 'medical_consultation');
});

test('AI services: a birth is not a shop delivery', () => {
  assert.notEqual(answerServiceQuestion('বিড়ালের বাচ্চা ডেলিভারি হতে কত সময় লাগে', 'bn')?.id, 'delivery');
});

test('AI services: a cat question ignores the shared dog profile', () => {
  const dog = { name: 'Milo', species: 'dog', allergies: 'chicken' };
  const cat = generateAssistantReply('বিড়ালের খাবার কী দেব?', 'bn', dog);
  assert.match(cat.content, /বিড়াল সম্পূর্ণ মাংসাশী/);
  assert.doesNotMatch(cat.content, /Milo/);
  assert.match(generateAssistantReply('What food is safe for my pet?', 'en', dog).content, /Milo/);
});

test('AI services: every answer follows the safety rule', () => {
  for (const { id, bn, en } of listServiceAnswers()) {
    assert.equal(findProhibitedContent(bn), null, `${id} bn`);
    assert.equal(findProhibitedContent(en), null, `${id} en`);
  }
});

test('AI services: every link opens a page on web and mobile', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
  for (const { id, paths } of listServiceAnswers()) {
    for (const p of paths) {
      assert.ok(existsSync(path.join(root, 'apps/web/app/[locale]', p, 'page.tsx')), `${id}: web ${p}`);
      const mobile = ['', '(tabs)'].flatMap((group) => [`${p}.tsx`, `${p}/index.tsx`].map((f) => path.join(root, 'apps/mobile/app', group, f)));
      assert.ok(mobile.some((f) => existsSync(f)), `${id}: mobile ${p}`);
    }
  }
});
