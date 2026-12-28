/**
 * Builds the web app, starts it on its own port and runs the browser tests against it.
 *
 *   pnpm test:browser
 *
 * Uses the Chrome that is already on the computer. No database is involved: the tests answer
 * every Supabase request themselves (see app.ts), and all real settings are switched off here.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, SUPABASE_URL } from './app.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const WEB = path.join(ROOT, 'apps/web');
const NEXT = path.join(WEB, 'node_modules/next/dist/bin/next');
const PORT = new URL(BASE_URL).port;

/** The names, never the values, of every setting the app knows or this computer has set. */
function settingNames(): string[] {
  const files = [
    path.join(ROOT, '.env.example'),
    ...fs
      .readdirSync(WEB)
      .filter((name) => name.startsWith('.env'))
      .map((name) => path.join(WEB, name)),
  ];
  return files
    .filter((file) => fs.existsSync(file))
    .flatMap((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/gm)].map(
        (match) => match[1]!
      )
    )
    .filter((name) => name !== 'NODE_ENV');
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  // Empty rather than missing, or Next.js would read the value from an environment file
  ...Object.fromEntries(settingNames().map((name) => [name, ''])),
  NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-key-for-browser-tests-only-000000',
  SUPABASE_SERVICE_ROLE_KEY: 'local-service-key-for-browser-tests-only',
  NEXT_PUBLIC_ENABLE_DEMO_LOGIN: 'true',
  NEXT_TELEMETRY_DISABLED: '1',
};

function isTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect(port, 'localhost');
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

const start = (args: string[], cwd: string, stdio: 'inherit' | 'pipe' = 'inherit'): ChildProcess =>
  spawn(process.execPath, args, { cwd, env, stdio });

const finished = (child: ChildProcess): Promise<number> =>
  new Promise((resolve) => child.on('close', (code) => resolve(code ?? 1)));

async function untilReady(server: ChildProcess): Promise<void> {
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) break;
    if (await isTaken(Number(PORT))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('The web app did not start');
}

async function main(): Promise<number> {
  // `next dev` and `next build` share apps/web/.next and would break each other
  if (await isTaken(3000)) throw new Error('Port 3000 is in use. Stop `pnpm dev:web` first.');
  if (await isTaken(Number(PORT))) throw new Error(`Port ${PORT} is in use.`);

  const built = await finished(start([NEXT, 'build'], WEB));
  if (built !== 0) return built;

  const server = start([NEXT, 'start', '-p', PORT], WEB, 'pipe');
  // Its many notes about missing settings are shown only when a test fails
  const serverLog: Buffer[] = [];
  server.stdout?.on('data', (chunk: Buffer) => serverLog.push(chunk));
  server.stderr?.on('data', (chunk: Buffer) => serverLog.push(chunk));
  let code = 1;
  try {
    await untilReady(server);
    const tests = fs
      .readdirSync(HERE)
      .filter((name) => name.endsWith('.test.ts'))
      .map((name) => path.join(HERE, name));
    // One file at a time, or the pages get too slow on a small computer
    const args = ['--experimental-strip-types', '--test', '--test-concurrency=1', ...tests];
    code = await finished(start(args, ROOT));
  } finally {
    server.kill();
    if (code !== 0) console.log(`\n----- Web app -----\n${Buffer.concat(serverLog).toString('utf8')}`);
  }
  return code;
}

main().then(
  (code) => process.exit(code),
  (error: Error) => {
    console.error(error.message);
    process.exit(1);
  }
);
