/**
 * Pranora Master E2E Test Runner (REL-1)
 * Owner: Afridi | Sprint: S7
 *
 * Runs every test file in the folders listed in SUITES. The critical flows cover:
 * 1. Auth, Phone OTP & Multi-role verification (AUTH-1, AUTH-5)
 * 2. Spatial Vet Discovery & Emergency Mode (MAP-1, MAP-7)
 * 3. Appointment Booking & Cash Payment (APT-1, APT-3, PAY-1)
 * 4. Urgent Rescue, 15-min SLA & Case Closure (RSC-1, RSC-6, RSC-7)
 * 5. Adoption Application, Review & Handover (ADP-1, ADP-3, ADP-5, ADP-6)
 * 6. Pet Vaccine Schedule, Notes & SMS Reminders (HLT-1, HLT-7, HLT-2, HLT-6)
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Every `*.test.ts` file in these folders runs, so a new file cannot be forgotten. */
const SUITES = [
  { name: 'Critical flows', folder: 'tests/e2e' },
  { name: 'Web helpers', folder: 'apps/web/lib' },
  { name: 'Form rules', folder: 'packages/validation/src' },
  { name: 'Shared API', folder: 'packages/api/src' },
];

interface Result {
  file: string;
  passed: boolean;
  duration: number;
}

function findTests(folder: string): string[] {
  const files = fs
    .readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .map((file) => path.posix.join(folder, file.replaceAll('\\', '/')))
    .filter((file) => file.endsWith('.test.ts') && !file.includes('/node_modules/'))
    .sort();
  // A moved folder must not look like a pass
  if (files.length === 0) throw new Error(`No test files in ${folder}`);
  return files;
}

/** Runs one file and prints its full output only when it fails. */
function runFile(file: string): Promise<Result> {
  const startTime = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--test', file], {
      cwd: ROOT,
    });
    const output: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => output.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => output.push(chunk));
    child.on('close', (code) => {
      const passed = code === 0;
      if (!passed) console.log(`\n----- ${file} -----\n${Buffer.concat(output).toString('utf8')}`);
      resolve({ file, passed, duration: Date.now() - startTime });
    });
  });
}

const suites = SUITES.map((suite) => ({ ...suite, files: findTests(suite.folder) }));
const queue = suites.flatMap((suite) => suite.files);
const total = queue.length;
const results = new Map<string, Result>();

console.log(`🚀 Pranora tests: ${total} files\n`);

async function work(): Promise<void> {
  for (let file = queue.shift(); file; file = queue.shift()) {
    results.set(file, await runFile(file));
  }
}
await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, work));

for (const suite of suites) {
  console.log(`\n📊 ${suite.name}`);
  for (const file of suite.files) {
    const { passed, duration } = results.get(file)!;
    console.log(`  ${passed ? '✅ PASS' : '❌ FAIL'} ${path.posix.relative(suite.folder, file)} (${duration}ms)`);
  }
}

const failed = [...results.values()].filter((result) => !result.passed).length;
console.log(`\nTotal: ${total} files | Passed: ${total - failed} | Failed: ${failed}\n`);
process.exit(failed > 0 ? 1 : 0);
