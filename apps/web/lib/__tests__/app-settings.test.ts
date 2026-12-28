import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_MAINTENANCE, readSetting } from '../appSettings.ts';

describe('Admin settings', () => {
  test('a switch that is missing keeps its default, and unknown ones are dropped', () => {
    assert.deepEqual(readSetting('feature_flags', { shop: false, surprise: true }), {
      ...DEFAULT_FEATURE_FLAGS,
      shop: false,
    });
  });

  test('a switch that is not on or off is refused', () => {
    for (const shop of ['false', 0, null]) assert.equal(readSetting('feature_flags', { shop }), null);
  });

  test('maintenance needs a clear on or off, and always has a message', () => {
    assert.equal(readSetting('maintenance_mode', { enabled: 'yes' }), null);
    assert.deepEqual(readSetting('maintenance_mode', { enabled: true, message_bn: '  ', message_en: 5 }), {
      ...DEFAULT_MAINTENANCE,
      enabled: true,
    });
  });

  test('a long message is cut and spaces around it go', () => {
    const setting = readSetting('maintenance_mode', { enabled: true, message_en: `  ${'a'.repeat(400)}  ` });
    assert.ok(setting && 'message_en' in setting);
    assert.equal(setting.message_en, 'a'.repeat(300));
  });

  test('other keys and values that are not objects are refused', () => {
    assert.equal(readSetting('prices', { enabled: true }), null);
    for (const value of [null, undefined, true, 'on']) assert.equal(readSetting('feature_flags', value), null);
  });
});
