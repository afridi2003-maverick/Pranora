import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loginSchema } from '../auth.ts';
import { normalizeBdPhoneInput, typedPhoneSchema } from '../common.ts';

describe('Phone numbers as people type them', () => {
  test('Bangla digits work like English ones', () => {
    for (const typed of ['০১৭১২৩৪৫৬৭৮', '+৮৮০ ১৭১২-৩৪৫৬৭৮', '০০৮৮০১৭১২৩৪৫৬৭৮', '01৭১২345678']) {
      assert.equal(normalizeBdPhoneInput(typed), '+8801712345678', typed);
    }
    const login = loginSchema.safeParse({ phone: ' ০১৭১২৩৪৫৬৭৮ ', password: 'x' });
    assert.equal(login.data?.phone, '+8801712345678');
  });

  test('numbers that are not Bangladeshi mobile numbers are still refused', () => {
    const schema = typedPhoneSchema('bad');
    for (const typed of ['', '০১২১২৩৪৫৬৭৮', '০১৭১২৩৪৫৬৭', '+1 212 555 0100', 'phone']) {
      assert.equal(schema.safeParse(typed).success, false, typed);
    }
  });
});
