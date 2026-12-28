import test from 'node:test';
import assert from 'node:assert/strict';
import { KB_INDEX } from '../kb-index.generated.ts';
import { buildKbIndex } from '../build-index.ts';
import { collectKbPassages } from '../sources.ts';

/**
 * Guards against a stale committed index: if the KB sources OR the index-build
 * logic change without re-running `pnpm --filter @pranora/api kb:build`, this
 * fails. Compares full content (not just the source hash), so a tokenizer
 * change is caught too.
 */
test('KB index: committed kb-index.generated.ts is in sync with sources', () => {
  const fresh = buildKbIndex(collectKbPassages());

  assert.equal(
    KB_INDEX.sourceHash,
    fresh.sourceHash,
    'sourceHash drift — run: pnpm --filter @pranora/api kb:build'
  );
  assert.deepEqual(
    KB_INDEX.byLocale,
    fresh.byLocale,
    'index content drift — run: pnpm --filter @pranora/api kb:build'
  );
});

test('KB index: has both locales with matching passage counts', () => {
  assert.ok(KB_INDEX.byLocale.bn.passageCount > 0);
  assert.equal(KB_INDEX.byLocale.bn.passageCount, KB_INDEX.byLocale.en.passageCount);
});
