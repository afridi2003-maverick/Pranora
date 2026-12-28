import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResetEmail, buildSignupCodeEmail } from '../../apps/web/lib/authEmailText.ts';
import { forgotPasswordSchema, resendSignUpOtpSchema, verifySignUpOtpSchema } from '../../packages/validation/src/auth.ts';

test('Forgot password: takes a phone in any usual form or an email', () => {
  const read = (identifier: string) => {
    const parsed = forgotPasswordSchema.safeParse({ identifier });
    return parsed.success ? parsed.data.identifier : null;
  };
  assert.equal(read('01712345678'), '+8801712345678');
  assert.equal(read('+880 1712-345678'), '+8801712345678');
  assert.equal(read(' Rina@Example.com '), 'rina@example.com');
  assert.equal(read('rina'), null);
  assert.equal(read('12345'), null);
});

test('Resend code: needs the password, so strangers cannot use it with a phone alone', () => {
  assert.equal(resendSignUpOtpSchema.safeParse({ phone: '01712345678' }).success, false);
});

test('Sign up code: every length Supabase can send is accepted', () => {
  const accepts = (code: string) =>
    verifySignUpOtpSchema.safeParse({ phone: '01712345678', code, password: 'x' }).success;
  for (const code of ['012345', '01234567', '0123456789']) assert.ok(accepts(code), code);
  for (const code of ['', '12345', '12345678901', '1234 5678', 'abcdef']) assert.ok(!accepts(code), code);
});

test('Auth emails: code, link and login number are in both parts, in both languages', () => {
  const url = 'https://example.com/bn/auth/callback?type=recovery&token_hash=abc';
  for (const lang of ['bn', 'en'] as const) {
    const code = buildSignupCodeEmail(lang, '012345');
    assert.ok(code.html.includes('012345') && code.text.includes('012345'));
    const reset = buildResetEmail(lang, url, '+8801712345678');
    assert.ok(reset.text.includes(url) && reset.text.includes('+8801712345678'));
    assert.ok(reset.html.includes('token_hash=abc') && reset.html.includes('+8801712345678'));
    assert.ok(!/null|undefined/.test(buildResetEmail(lang, url, null).html));
  }
});
