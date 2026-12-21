import test from 'node:test';
import assert from 'node:assert/strict';
import { signUpSchema, normalizeBdPhoneInput } from '../auth.ts';

test('normalizeBdPhoneInput handles all common Bangladeshi mobile formats', () => {
  assert.equal(normalizeBdPhoneInput('01712345678'), '+8801712345678');
  assert.equal(normalizeBdPhoneInput('8801712345678'), '+8801712345678');
  assert.equal(normalizeBdPhoneInput('+8801712345678'), '+8801712345678');
  assert.equal(normalizeBdPhoneInput('008801712345678'), '+8801712345678');
  assert.equal(normalizeBdPhoneInput('+880 1812-345678'), '+8801812345678');
});

test('signUpSchema accepts valid payload and normalizes phone and email', () => {
  const result = signUpSchema.safeParse({
    fullName: '  Zimia Rahman  ',
    phone: '01712-345678',
    email: '  Zimia@Example.COM  ',
    password: 'Password123',
    confirmPassword: 'Password123',
    locale: 'bn',
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.fullName, 'Zimia Rahman');
    assert.equal(result.data.phone, '+8801712345678');
    assert.equal(result.data.email, 'zimia@example.com');
    assert.equal(result.data.locale, 'bn');
  }
});

test('signUpSchema strictly requires a valid Bangladeshi phone number', () => {
  const missingPhone = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '',
    email: 'zimia@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(missingPhone.success, false);
  if (!missingPhone.success) {
    assert.equal(missingPhone.error.issues[0]?.path[0], 'phone');
  }

  const invalidPrefix = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '01212345678',
    email: 'zimia@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(invalidPrefix.success, false);
  if (!invalidPrefix.success) {
    assert.equal(invalidPrefix.error.issues[0]?.path[0], 'phone');
  }

  const tooShort = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '01712345',
    email: 'zimia@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(tooShort.success, false);
  if (!tooShort.success) {
    assert.equal(tooShort.error.issues[0]?.path[0], 'phone');
  }
});

test('signUpSchema rejects weak passwords, mismatch, and invalid email', () => {
  const weakPwd = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '01712345678',
    email: 'zimia@example.com',
    password: 'onlyletters',
    confirmPassword: 'onlyletters',
  });
  assert.equal(weakPwd.success, false);

  const mismatch = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '01712345678',
    email: 'zimia@example.com',
    password: 'Password123',
    confirmPassword: 'Password456',
  });
  assert.equal(mismatch.success, false);
  if (!mismatch.success) {
    assert.equal(mismatch.error.issues[0]?.path[0], 'confirmPassword');
  }

  const badEmail = signUpSchema.safeParse({
    fullName: 'Zimia Rahman',
    phone: '01712345678',
    email: 'not-an-email',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(badEmail.success, false);
  if (!badEmail.success) {
    assert.equal(badEmail.error.issues[0]?.path[0], 'email');
  }
});
