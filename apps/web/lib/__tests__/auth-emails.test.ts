import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildResetEmail, buildSignupCodeEmail } from '../authEmailText.ts';
import { buildVerificationEmail } from '../verificationEmail.ts';

const LANGS = ['bn', 'en'] as const;

describe('Account emails', () => {
  test('the sign up code is in the subject, the page and the plain text', () => {
    for (const lang of LANGS) {
      const mail = buildSignupCodeEmail(lang, '12345678');
      for (const part of [mail.subject, mail.html, mail.text]) assert.ok(part.includes('12345678'), lang);
    }
  });

  test('the reset email names the login number only when the account has one', () => {
    const url = 'https://example.test/reset?a=1&b=2';
    for (const lang of LANGS) {
      const mail = buildResetEmail(lang, url, '+8801712345678');
      assert.ok(mail.html.includes('+8801712345678'));
      assert.ok(mail.text.includes('+8801712345678'));
      assert.ok(mail.text.includes(url));
      assert.ok(mail.html.includes('href="https://example.test/reset?a=1&amp;b=2"'));

      for (const phone of [null, undefined]) {
        const without = buildResetEmail(lang, url, phone);
        assert.doesNotMatch(without.html + without.text, /null|undefined|login phone number|লগইন মোবাইল নম্বর/);
      }
    }
  });

  test('nothing a person typed can add its own HTML', () => {
    for (const locale of LANGS) {
      const { html } = buildVerificationEmail({
        locale,
        email: '<img src=x onerror=alert(1)>@example.test',
        code: '123456',
        verifyUrl: 'https://example.test/"><script>alert(1)</script>',
      });
      assert.doesNotMatch(html, /<img|<script/);
      assert.ok(html.includes('&lt;img'));
    }
  });
});
