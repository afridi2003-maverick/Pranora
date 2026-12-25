// ============================================================
// Supabase Edge Function: send-sms
// Custom SMS hook for Supabase Auth (Phone OTP) & urgent alerts
// Owner: afridi | Task: AUTH-1 & NOTIF-1
//
// Hardened for AUDIT FIND-32:
//  - requires the service-role key, SEND_SMS_HOOK_SECRET or a hook request signed with it;
//  - no wildcard CORS (this is a server-to-server hook, not a browser API);
//  - never logs the OTP/message (was a plaintext OTP leak into logs);
//  - only reports success when the gateway actually accepted the message
//    (previously it returned "sent successfully" while sending nothing).
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { gatewayRefused, isSignedHook } from './hook.ts';

interface SendSmsRequest {
  phone?: string;
  recipient?: string;
  otp?: string;
  token?: string;
  message?: string;
  /** Supabase Auth hook: the phone and code arrive in these two. */
  user?: { phone?: string };
  sms?: { otp?: string };
}

// Server-to-server only: do not advertise a permissive cross-origin policy.
// If a browser origin ever legitimately needs this, set SMS_ALLOWED_ORIGIN.
const allowedOrigin = Deno.env.get('SMS_ALLOWED_ORIGIN')?.trim() || '';
const baseHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
const corsHeaders: Record<string, string> = allowedOrigin
  ? {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hook-secret',
      'Vary': 'Origin',
    }
  : {};

function timingSafeEqual(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

// Our own functions send the service-role key or the hook secret itself.
// Supabase Auth signs its request instead, see isSignedHook().
function isAuthorized(req: Request): boolean {
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const hookSecret = Deno.env.get('SEND_SMS_HOOK_SECRET')?.trim();

  const authz = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  const headerSecret = req.headers.get('x-hook-secret')?.trim() || '';

  if (serviceRoleKey && authz && timingSafeEqual(authz, serviceRoleKey)) return true;
  if (hookSecret && headerSecret && timingSafeEqual(headerSecret, hookSecret)) return true;
  if (hookSecret && authz && timingSafeEqual(authz, hookSecret)) return true;
  return false;
}

function redactPhone(phone: string): string {
  return phone.length <= 4 ? '***' : `${phone.slice(0, 3)}***${phone.slice(-2)}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const rawBody = await req.text();
  const fromAuthHook = await isSignedHook(req.headers, rawBody, Deno.env.get('SEND_SMS_HOOK_SECRET'));

  if (!fromAuthHook && !isAuthorized(req)) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, ...baseHeaders } }
    );
  }

  try {
    const payload: SendSmsRequest = JSON.parse(rawBody);

    const targetPhone = payload.user?.phone || payload.phone || payload.recipient;
    const otpCode = payload.sms?.otp || payload.otp || payload.token;

    if (!targetPhone) {
      return new Response(
        JSON.stringify({ error: 'Recipient phone number is required' }),
        { status: 400, headers: { ...corsHeaders, ...baseHeaders } }
      );
    }

    if (!payload.message && !otpCode) {
      return new Response(
        JSON.stringify({ error: 'A message or code is required' }),
        { status: 400, headers: { ...corsHeaders, ...baseHeaders } }
      );
    }

    // Format phone number to standard Bangladesh format (+8801XXXXXXXXX)
    let formattedPhone = targetPhone.replace(/[\s-]/g, '');
    if (formattedPhone.startsWith('01')) {
      formattedPhone = '+88' + formattedPhone;
    } else if (formattedPhone.startsWith('8801')) {
      formattedPhone = '+' + formattedPhone;
    }

    const messageText =
      payload.message ||
      `আপনার Pranora OTP: ${otpCode}। ৫ মিনিটের মধ্যে ব্যবহার করুন। কাউকে শেয়ার করবেন না।`;

    const smsGatewayApiKey = Deno.env.get('BD_SMS_GATEWAY_API_KEY');
    const smsGatewaySenderId = Deno.env.get('BD_SMS_GATEWAY_SENDER_ID') || 'Pranora';
    const smsGatewayUrl = Deno.env.get('BD_SMS_GATEWAY_URL');

    if (smsGatewayApiKey && smsGatewayUrl) {
      // Production: send to the real BD SMS gateway and surface its outcome.
      // Never claim success unless the gateway actually accepted the message.
      const gwRes = await fetch(smsGatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_token: smsGatewayApiKey,
          sid: smsGatewaySenderId,
          msisdn: formattedPhone,
          sms: messageText,
          // SSL Wireless requires a unique id of at most 20 characters
          csms_id: crypto.randomUUID().replace(/-/g, '').slice(0, 20),
        }),
        // Supabase Auth gives the whole hook 5 seconds
        signal: AbortSignal.timeout(4000),
      });

      if (!gwRes.ok || gatewayRefused(await gwRes.json().catch(() => null))) {
        // Do not log the OTP/message; only a redacted phone and status.
        console.error(`[send-sms] gateway rejected (${gwRes.status}) for ${redactPhone(formattedPhone)}`);
        return new Response(
          JSON.stringify({ success: false, error: `SMS gateway error (${gwRes.status})` }),
          { status: 502, headers: { ...corsHeaders, ...baseHeaders } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, phone: formattedPhone, delivery: 'gateway' }),
        { status: 200, headers: { ...corsHeaders, ...baseHeaders } }
      );
    }

    if (smsGatewayApiKey && !smsGatewayUrl) {
      // Misconfigured: a key but no endpoint. Fail honestly rather than pretend.
      console.error('[send-sms] BD_SMS_GATEWAY_API_KEY set but BD_SMS_GATEWAY_URL missing');
      return new Response(
        JSON.stringify({ success: false, error: 'SMS gateway URL not configured' }),
        { status: 500, headers: { ...corsHeaders, ...baseHeaders } }
      );
    }

    if (fromAuthHook) {
      // Otherwise sign up would ask for a code that was never sent
      console.error('[send-sms] sign up code not sent: no SMS gateway configured');
      return new Response(
        JSON.stringify({ error: { http_code: 500, message: 'SMS gateway not configured' } }),
        { status: 500, headers: { ...corsHeaders, ...baseHeaders } }
      );
    }

    // Development / local testing: no gateway configured. Do not log the code.
    // Mark the response as a dev log so callers never mistake it for real delivery.
    console.log(`[send-sms] dev hook invoked for ${redactPhone(formattedPhone)} (no gateway configured)`);
    return new Response(
      JSON.stringify({ success: true, phone: formattedPhone, delivery: 'dev_log' }),
      { status: 200, headers: { ...corsHeaders, ...baseHeaders } }
    );
  } catch (error: any) {
    console.error('Error in send-sms edge function:', error?.message || error);
    return new Response(
      JSON.stringify({ error: error?.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, ...baseHeaders } }
    );
  }
});
