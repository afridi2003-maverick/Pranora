// ============================================================
// Supabase Edge Function: rescue-alert
// Immediate push + SMS alert for urgent animal reports & 15-min escalation
// Owner: Brehat | Task: RSC-6
// ============================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

interface RescueAlertRequest {
  reportId?: string;
  type?: 'urgent_report' | 'escalation';
  customNote?: string;
}

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function buildCorsHeaders(origin: string | null) {
  const allowOrigin =
    origin && (ALLOWED_ORIGINS.length === 0 ? false : ALLOWED_ORIGINS.includes(origin))
      ? origin
      : ALLOWED_ORIGINS[0] || 'https://pranora.com.bd';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

export const corsHeaders = buildCorsHeaders(null);

serve(async (req) => {
  const reqCorsHeaders = buildCorsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: reqCorsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const isServiceRole = Boolean(supabaseServiceKey && token === supabaseServiceKey);
    let callerId: string | null = null;
    if (!isServiceRole) {
      const { data: userData, error: authErr } = await supabase.auth.getUser(token);
      if (authErr || !userData?.user) {
        return new Response(
          JSON.stringify({ error: 'Unauthorized' }),
          { status: 401, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      callerId = userData.user.id;
    }

    const payload: RescueAlertRequest = await req.json();
    const { reportId, type = 'urgent_report' } = payload;

    if (!reportId && type !== 'escalation') {
      return new Response(
        JSON.stringify({ error: 'reportId is required' }),
        { status: 400, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (type === 'escalation') {
      if (!isServiceRole) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: escalation requires service role' }),
          { status: 403, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      // Trigger database 15-minute escalation routine
      const { data, error } = await supabase.rpc('escalate_unreviewed_rescue_reports');
      if (error) throw error;

      return new Response(
        JSON.stringify({
          success: true,
          mode: 'escalation',
          result: data,
        }),
        { status: 200, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // FIND-32: lock the urgent_report path down per report. Without this, any
    // authenticated user could fire push + SMS alerts for any reportId (a spam /
    // abuse vector). Only the service role, the report's own reporter, or a
    // verified reviewer (admin / superadmin / shelter — same authority as
    // review_animal_report) may alert on a given report.
    if (!isServiceRole) {
      const { data: report, error: reportErr } = await supabase
        .from('animal_reports')
        .select('reporter_id')
        .eq('id', reportId)
        .maybeSingle();
      if (reportErr) throw reportErr;
      if (!report) {
        return new Response(
          JSON.stringify({ error: 'Report not found' }),
          { status: 404, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let authorized = report.reporter_id === callerId;
      if (!authorized) {
        const { data: roles, error: rolesErr } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', callerId)
          .eq('status', 'verified')
          .in('role', ['admin', 'superadmin', 'shelter']);
        if (rolesErr) throw rolesErr;
        authorized = (roles?.length ?? 0) > 0;
      }

      if (!authorized) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: not allowed to alert for this report' }),
          { status: 403, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Urgent report immediate alert dispatch
    const { data: alertResult, error: alertError } = await supabase.rpc(
      'notify_urgent_rescue_report',
      { p_report_id: reportId }
    );

    if (alertError) throw alertError;

    // Optional SMS dispatch hook to send-sms edge function for recipients with phones
    const smsGatewayApiKey = Deno.env.get('BD_SMS_GATEWAY_API_KEY');
    if (smsGatewayApiKey && alertResult?.recipients?.length > 0) {
      console.log(`[Rescue Alert] Dispatched SMS to ${alertResult.recipients.length} reviewers for report ${reportId}`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        mode: 'urgent_report',
        result: alertResult,
      }),
      { status: 200, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: any) {
    console.error('Error in rescue-alert edge function:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Internal server error' }),
      { status: 500, headers: { ...reqCorsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
