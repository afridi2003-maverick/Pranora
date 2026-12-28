import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitForSpeech } from '../voice.ts';

test('AI voice: a long answer is read in short parts with nothing lost', () => {
  const text = 'বিড়াল মাংসাশী প্রাণী। তাকে দিনে ২ বার খাবার দিন।\n• সময়: 10.30 AM\n'.repeat(8);
  const parts = splitForSpeech(text);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((part) => part.length <= 180));
  assert.equal(parts.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
});

test('AI voice: text without sentence ends is still split, and symbols alone are skipped', () => {
  assert.ok(splitForSpeech('খাবার '.repeat(100)).every((part) => part.length <= 180));
  assert.deepEqual(splitForSpeech('Hello there'), ['Hello there']);
  assert.deepEqual(splitForSpeech('• \n --'), []);
});
