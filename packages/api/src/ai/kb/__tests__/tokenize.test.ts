import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { tokenize } from '../tokenize.ts';

describe('Splitting questions into words', () => {
  test('a word is the same with and without the invisible joiners that keyboards add', () => {
    const plain = '\u09b0\u09cd\u09af\u09be\u09ac\u09bf\u09b8'; // rabies
    assert.deepEqual(tokenize(plain), [plain]);
    for (const joiner of ['\u200d', '\u200c']) {
      assert.deepEqual(tokenize(plain[0] + joiner + plain.slice(1)), [plain]);
    }
  });

  test('both ways to type the same letter give the same word', () => {
    const one = '\u099f\u09be\u09df\u09ab\u09df\u09c7\u09a1'; // typhoid
    const two = one.replaceAll('\u09df', '\u09af\u09bc');
    assert.notEqual(one, two);
    assert.deepEqual(tokenize(one), tokenize(two));
  });

  test('endings do not hide a word', () => {
    assert.deepEqual(tokenize('কুকুরের'), tokenize('কুকুর'));
    assert.deepEqual(tokenize('Vaccines'), tokenize('vaccine'));
  });

  test('words that say nothing are left out', () => {
    assert.deepEqual(tokenize('How do I get my pets a vaccine?'), ['get', 'vaccine']);
    assert.deepEqual(tokenize('?! ...'), []);
  });
});
