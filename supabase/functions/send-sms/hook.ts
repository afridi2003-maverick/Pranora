// Rules for the Supabase Auth "Send SMS" hook and the gateway answer.
// Kept free of Deno and URL imports so tests/e2e/send-sms.e2e.test.ts can load it in Node.

const TOLERANCE_SECONDS = 5 * 60;

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks the Standard Webhooks signature that Supabase Auth puts on a hook request.
 * `secrets` is the value from the dashboard: `v1,whsec_<base64>`, several separated by `|`.
 */
export async function isSignedHook(
  headers: Headers,
  rawBody: string,
  secrets: string | undefined,
  nowSeconds = Date.now() / 1000
): Promise<boolean> {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!secrets || !id || !timestamp || !signatures) return false;
  // Also false when the timestamp is not a number
  if (!(Math.abs(nowSeconds - Number(timestamp)) <= TOLERANCE_SECONDS)) return false;

  const given = signatures.split(' ').map((s) => s.replace(/^v1,/, ''));
  for (const secret of secrets.split('|')) {
    const encoded = secret.trim().match(/^v1,whsec_(.+)$/)?.[1];
    if (!encoded) continue;
    const key = await crypto.subtle.importKey(
      'raw',
      Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`));
    const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
    if (given.some((signature) => sameText(signature, expected))) return true;
  }
  return false;
}

/** Some gateways answer 200 and report the refusal in the body: `{ "status": "FAILED" }`. */
export function gatewayRefused(body: unknown): boolean {
  const status = (body as { status?: unknown } | null)?.status;
  return typeof status === 'string' && /^(fail|error)/i.test(status);
}
