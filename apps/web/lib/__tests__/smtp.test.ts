import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMimeMessage, readSmtpConfigFromEnv } from '../smtp.ts';

test('SMTP: builds valid multipart MIME message with UTF-8 subject and sanitized headers', () => {
  const mime = buildMimeMessage({
    from: 'Pranora <pranora160@gmail.com>\r\nBcc: attacker@evil.test',
    to: 'user@example.com',
    subject: 'প্রাণোরা — যাচাই কোড (123456)',
    text: 'Verification code: 123456',
    html: '<p>Verification code: <strong>123456</strong></p>',
  });

  assert.ok(!mime.includes('\r\nBcc: attacker@evil.test'));
  assert.match(mime, /^From: Pranora <pranora160@gmail\.com>/m);
  assert.match(mime, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(mime, /Content-Type: multipart\/alternative/);
  assert.match(mime, /Content-Transfer-Encoding: base64/);
});

test('SMTP: readSmtpConfigFromEnv returns null without credentials and defaults to Gmail 465', () => {
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevHost = process.env.SMTP_HOST;
  const prevPort = process.env.SMTP_PORT;

  try {
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    assert.equal(readSmtpConfigFromEnv(), null);

    process.env.SMTP_USER = 'pranora160@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;

    const cfg = readSmtpConfigFromEnv();
    assert.ok(cfg);
    assert.equal(cfg.host, 'smtp.gmail.com');
    assert.equal(cfg.port, 465);
    assert.equal(cfg.user, 'pranora160@gmail.com');
    assert.equal(cfg.from, 'Pranora <pranora160@gmail.com>');
  } finally {
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
    else delete process.env.SMTP_USER;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
    else delete process.env.SMTP_PASS;
    if (prevHost !== undefined) process.env.SMTP_HOST = prevHost;
    else delete process.env.SMTP_HOST;
    if (prevPort !== undefined) process.env.SMTP_PORT = prevPort;
    else delete process.env.SMTP_PORT;
  }
});
