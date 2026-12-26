// Makes the keys for push notifications, once per project:
//   node supabase/functions/send-push/generate-keys.mjs you@example.com
// The secrets go to .env.push.local, which Git ignores. Only the public key is printed.
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes, webcrypto } from 'node:crypto';

const FILE = '.env.push.local';
const contact = process.argv[2];

if (!contact?.includes('@')) {
  console.error('Add a contact email. The push services use it when something is wrong.');
  process.exit(1);
}
if (existsSync(FILE)) {
  console.error(`${FILE} already exists. New keys would switch off every device, so nothing was changed.`);
  process.exit(1);
}

const { subtle } = webcrypto;
const keys = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const exported = {
  publicKey: await subtle.exportKey('jwk', keys.publicKey),
  privateKey: await subtle.exportKey('jwk', keys.privateKey),
};
const publicKey = Buffer.from(await subtle.exportKey('raw', keys.publicKey)).toString('base64url');

writeFileSync(
  FILE,
  [
    `VAPID_KEYS='${JSON.stringify(exported)}'`,
    `PUSH_CONTACT=mailto:${contact}`,
    `PUSH_SECRET=${randomBytes(32).toString('hex')}`,
    '',
  ].join('\n'),
  { mode: 0o600 }
);

console.log(`Secrets saved in ${FILE}.`);
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
