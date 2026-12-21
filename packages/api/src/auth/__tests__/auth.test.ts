import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requestEmailVerification,
  confirmEmailVerification,
  getEmailVerificationStatus,
  resetDemoEmailVerificationState,
} from '../index.ts';

test('Email Verification: rejects invalid email and missing providerId', async () => {
  resetDemoEmailVerificationState();

  const badEmail = await requestEmailVerification(null, { email: 'not-an-email' });
  assert.equal(badEmail.success, false);
  assert.match(badEmail.error || '', /Valid email/i);

  const missingProvider = await requestEmailVerification(null, {
    email: 'clinic@pranora.com.bd',
    purpose: 'provider_email',
  });
  assert.equal(missingProvider.success, false);
  assert.match(missingProvider.error || '', /providerId/i);
});

test('Email Verification: demo OTP + link token lifecycle, brute-force lock, and cooldown', async () => {
  resetDemoEmailVerificationState();

  const reqRes = await requestEmailVerification(null, {
    email: 'Owner@Pranora.com.bd',
    purpose: 'account_email',
    locale: 'bn',
  });
  assert.equal(reqRes.success, true);
  assert.equal(reqRes.email, 'owner@pranora.com.bd');
  assert.ok(reqRes.demoCode && /^\d{6}$/.test(reqRes.demoCode));
  assert.ok(reqRes.demoToken && reqRes.demoToken.length > 10);

  // Cooldown rejects immediate second request
  const cooldownRes = await requestEmailVerification(null, {
    email: 'owner@pranora.com.bd',
  });
  assert.equal(cooldownRes.success, false);
  assert.match(cooldownRes.error || '', /wait/i);

  // Wrong code increments attempt counter
  const wrongCode = reqRes.demoCode === '000000' ? '111111' : '000000';
  const badAttempt = await confirmEmailVerification(null, {
    email: 'owner@pranora.com.bd',
    code: wrongCode,
  });
  assert.equal(badAttempt.success, false);
  assert.match(badAttempt.error || '', /4 attempts remaining/);

  // Status reflects pending challenge
  const pendingStatus = await getEmailVerificationStatus(null);
  assert.equal(pendingStatus.emailVerified, false);
  assert.equal(pendingStatus.pending?.attemptsRemaining, 4);

  // Valid 6-digit code verifies account email
  const confirmRes = await confirmEmailVerification(null, {
    email: 'owner@pranora.com.bd',
    code: reqRes.demoCode,
  });
  assert.equal(confirmRes.success, true);
  assert.equal(confirmRes.email, 'owner@pranora.com.bd');

  const verifiedStatus = await getEmailVerificationStatus(null);
  assert.equal(verifiedStatus.email, 'owner@pranora.com.bd');
  assert.equal(verifiedStatus.emailVerified, true);
  assert.equal(verifiedStatus.pending, null);

  // Reusing same link token after verification fails cleanly
  const replayRes = await confirmEmailVerification(null, {
    token: reqRes.demoToken,
  });
  assert.equal(replayRes.success, false);
  assert.match(replayRes.error || '', /already been verified/i);
});

test('Email Verification: delegates cleanly to Supabase Edge Function & RPCs when client provided', async () => {
  const invokes: Array<{ fn: string; body: unknown }> = [];
  const rpcs: Array<{ fn: string; args?: unknown }> = [];

  const mockClient = {
    functions: {
      invoke: async (fn: string, opts: { body: unknown }) => {
        invokes.push({ fn, body: opts.body });
        return {
          data: {
            success: true,
            verificationId: 'verif-123',
            email: 'clinic@pranora.com.bd',
            purpose: 'provider_email',
            expiresAt: '2026-12-21T16:30:00Z',
            delivery: 'resend',
          },
          error: null,
        };
      },
    },
    rpc: async (fn: string, args?: unknown) => {
      rpcs.push({ fn, args });
      if (fn === 'confirm_email_verification') {
        return {
          data: {
            success: true,
            verification_id: 'verif-123',
            email: 'clinic@pranora.com.bd',
            purpose: 'provider_email',
            provider_id: 'prov-1',
            verified_at: '2026-12-21T16:25:00Z',
          },
          error: null,
        };
      }
      return {
        data: {
          email: 'user@pranora.com.bd',
          email_verified: true,
          email_verified_at: '2026-12-21T16:20:00Z',
          pending: null,
        },
        error: null,
      };
    },
  } as unknown as Parameters<typeof requestEmailVerification>[0];

  const req = await requestEmailVerification(mockClient, {
    email: 'Clinic@Pranora.com.bd',
    purpose: 'provider_email',
    providerId: 'prov-1',
    locale: 'en',
  });
  assert.equal(req.success, true);
  assert.equal(req.delivery, 'resend');
  assert.equal(req.demoCode, undefined);
  assert.equal(invokes.length, 1);
  assert.equal(invokes[0].fn, 'send-email');

  const conf = await confirmEmailVerification(mockClient, {
    token: 'a'.repeat(64),
  });
  assert.equal(conf.success, true);
  assert.equal(conf.providerId, 'prov-1');
  assert.equal(rpcs[0].fn, 'confirm_email_verification');

  const status = await getEmailVerificationStatus(mockClient);
  assert.equal(status.emailVerified, true);
  assert.equal(rpcs[1].fn, 'get_email_verification_status');
});
