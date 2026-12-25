// Starts the web app with a local stand-in for Supabase: roles only, every other table empty.
// Nothing leaves this computer. See ../references/browser-check.md
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 54399;
const root = fileURLToPath(new URL('../../../../', import.meta.url));

const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const person = (n, role, status = 'verified') => [
  id(n),
  [{ user_id: id(n), role, status, verified_by: null, verified_at: null, created_at: '2026-01-01T00:00:00Z' }],
];
const roles = Object.fromEntries([
  person(1, 'vet'),
  person(2, 'provider'),
  person(3, 'provider'),
  person(4, 'rescuer'),
  person(5, 'rescuer', 'pending'),
  person(6, 'provider'),
  person(7, 'rescuer', 'rejected'),
]);
const providerTypes = {
  [id(2)]: ['vet_clinic'],
  [id(3)]: ['pet_shop'],
  [id(6)]: ['vet_clinic', 'groomer'],
};

function callerId(req) {
  try {
    const payload = (req.headers.authorization ?? '').split('.')[1];
    return JSON.parse(Buffer.from(payload, 'base64url')).sub;
  } catch {
    return null;
  }
}

function answer(url, caller) {
  const eq = (name) => url.searchParams.get(name)?.replace('eq.', '');
  if (url.pathname.endsWith('/user_roles')) return roles[eq('user_id') ?? caller] ?? [];
  if (url.pathname.endsWith('/providers') && url.searchParams.get('select') === 'type') {
    return (providerTypes[eq('owner_user_id')] ?? []).map((type) => ({ type }));
  }
  if (url.pathname.endsWith('/profiles')) {
    return [{ id: caller, full_name: 'Test', email_verified: true, email_verified_at: '2026-01-01', locale: 'bn' }];
  }
  if (url.pathname.endsWith('/user')) {
    return { id: caller, aud: 'authenticated', role: 'authenticated', email: 't@example.test' };
  }
  return [];
}

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
  'content-type': 'application/json',
  'content-range': '*/0',
};

const server = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' || body === undefined ? '' : JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(200);

  const body = answer(new URL(req.url, 'http://localhost'), callerId(req));
  const wantsOne = (req.headers.accept ?? '').includes('vnd.pgrst.object');
  if (!wantsOne || !Array.isArray(body)) return send(200, body);
  if (body.length) return send(200, body[0]);
  return send(406, { code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' });
});

server.listen(PORT, '127.0.0.1', () => {
  const web = spawn('pnpm --filter web dev', {
    cwd: root,
    shell: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-stub-key-for-ui-check-only-000000',
      // Set empty so that an environment file cannot switch on the real services
      ...Object.fromEntries(
        [
          'SUPABASE_SERVICE_ROLE_KEY',
          'SMTP_HOST',
          'SMTP_USER',
          'SMTP_PASS',
          'RESEND_API_KEY',
          'SMS_API_KEY',
          'ANTHROPIC_API_KEY',
          'SSLCOMMERZ_STORE_ID',
          'SSLCOMMERZ_STORE_PASSWORD',
        ].map((name) => [name, ''])
      ),
      NEXT_PUBLIC_ENABLE_DEMO_LOGIN: 'true',
    },
  });
  web.on('exit', (code) => process.exit(code ?? 0));
});
