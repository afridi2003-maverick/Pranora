import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildResetEmail, buildSignupCodeEmail } from '../authEmailText.ts';
import { buildVerificationEmail } from '../verificationEmail.ts';
import { buildAdminAddedEmail } from '../authEmailText.ts';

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

  test('a new admin is told how to log in, in both languages', () => {
    const url = 'https://example.test/bn/staff-login';
    for (const isNewAccount of [true, false]) {
      const mail = buildAdminAddedEmail('admin', isNewAccount, url);
      for (const part of [mail.html, mail.text]) {
        assert.ok(part.includes(url));
        assert.match(part, /You are now an admin of Pranora/);
        assert.match(part, /অ্যাডমিন করা হয়েছে/);
        assert.equal(part.includes('The super admin will give you the password'), isNewAccount);
      }
    }
    assert.match(buildAdminAddedEmail('superadmin', true, url).text, /a super admin of Pranora/);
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
