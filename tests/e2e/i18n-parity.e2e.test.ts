/**
 * E2E / Static Parity Test: i18n Locale Completeness & Key Resolution (I18N-02)
 * Verifies all 20 bn/en locale files have identical nested keys and non-empty strings.
 */

import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localesRoot = path.resolve(__dirname, '../../packages/i18n/locales');

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Array<{ key: string; value: unknown }> {
  const entries: Array<{ key: string; value: unknown }> = [];
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      entries.push(...flattenKeys(v as Record<string, unknown>, p));
    } else {
      entries.push({ key: p, value: v });
    }
  }
  return entries;
}

test('I18N Parity: all bn and en locale namespaces match with non-empty strings', () => {
  const bnDir = path.join(localesRoot, 'bn');
  const enDir = path.join(localesRoot, 'en');

  const bnFiles = fs.readdirSync(bnDir).filter((f) => f.endsWith('.json')).sort();
  const enFiles = fs.readdirSync(enDir).filter((f) => f.endsWith('.json')).sort();

  assert.deepStrictEqual(bnFiles, enFiles, 'bn and en must contain identical namespace files');
  assert.ok(bnFiles.length >= 20, `Expected at least 20 namespaces, got ${bnFiles.length}`);

  for (const file of bnFiles) {
    const bnJson = JSON.parse(fs.readFileSync(path.join(bnDir, file), 'utf8')) as Record<string, unknown>;
    const enJson = JSON.parse(fs.readFileSync(path.join(enDir, file), 'utf8')) as Record<string, unknown>;

    const bnEntries = flattenKeys(bnJson);
    const enEntries = flattenKeys(enJson);

    const bnKeys = bnEntries.map((e) => e.key).sort();
    const enKeys = enEntries.map((e) => e.key).sort();

    assert.deepStrictEqual(bnKeys, enKeys, `Key mismatch in ${file}`);

    for (const entry of [...bnEntries, ...enEntries]) {
      if (typeof entry.value === 'string') {
        assert.ok(entry.value.trim().length > 0, `Empty string for ${file}:${entry.key}`);
      }
    }
  }
});
