import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { isAccountActive, isAssistantSwitchedOn } from '../assistantAccess.ts';

/** A database that gives one answer to every question. */
function answering(data: unknown, error: { message: string } | null = null) {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data, error }) };
  return { from: () => query } as unknown as Parameters<typeof isAccountActive>[0];
}

mock.method(console, 'error', () => {});

describe('Who may use the AI assistant', () => {
  test('the admin switch decides, and it is on until someone turns it off', async () => {
    assert.equal(await isAssistantSwitchedOn(answering({ value: { ai_vet: false } })), false);
    assert.equal(await isAssistantSwitchedOn(answering({ value: { ai_vet: true } })), true);
    assert.equal(await isAssistantSwitchedOn(answering(null)), true);
  });

  test('it stays off when the switch cannot be read, because answers cost money', async () => {
    assert.equal(await isAssistantSwitchedOn(answering(null, { message: 'down' })), false);
  });

  test('only an active account that is not blocked gets answers', async () => {
    const isActive = (row: object | null) => isAccountActive(answering(row), 'u1');
    assert.equal(await isActive({ account_status: 'active', is_blocked: false }), true);
    assert.equal(await isActive({ account_status: 'active', is_blocked: true }), false);
    assert.equal(await isActive({ account_status: 'suspended', is_blocked: false }), false);
    assert.equal(await isActive({ account_status: 'blocked', is_blocked: false }), false);
    assert.equal(await isActive(null), false);
    assert.equal(await isAccountActive(answering(null, { message: 'down' }), 'u1'), false);
  });
});
