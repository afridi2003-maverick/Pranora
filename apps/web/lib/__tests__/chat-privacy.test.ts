import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { areChatsPrivate } from '../chatPrivacy.ts';

/** Plays a database that answers with this error code, or without an error. */
const database = (code?: string) =>
  ({
    from: () => ({
      select: () => ({ limit: async () => ({ error: code ? { code } : null }) }),
    }),
  }) as unknown as SupabaseClient;

test('chats are stored only when the database keeps them private', async () => {
  assert.equal(await areChatsPrivate(database()), true);
  assert.equal(await areChatsPrivate(database('42501')), true);
  assert.equal(await areChatsPrivate(database('PGRST205')), false, 'the migration has not run');
  assert.equal(await areChatsPrivate(database('XX000')), false, 'not known');
});
