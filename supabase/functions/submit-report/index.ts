// ─────────────────────────────────────────────────────────────────────────────
// submit-report — checks the "I'm a human" box, then stores a report
//
// check.js sends the report with a Cloudflare Turnstile token. Cloudflare says
// whether the token is real; only then is submit_report_checked() called
// (migration 012), which applies the rate limits from migration 011.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   TURNSTILE_SECRET_KEY   required; without it no report is accepted
//   ALLOWED_ORIGINS        optional, comma-separated; default below
// ─────────────────────────────────────────────────────────────────────────────

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 10_000;

const DEFAULT_ORIGINS = [
  'https://scamharbor.com',
  'https://www.scamharbor.com',
  'https://scamharbor.netlify.app',
  'http://localhost:8888',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? DEFAULT_ORIGINS.join(','))
  .split(',').map((s) => s.trim()).filter(Boolean);

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Same rule as private.visitor_hash(): the first x-forwarded-for entry can be made up. */
function clientIp(req: Request): string {
  return req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || '';
}

/** Throws when Cloudflare can't be reached or our secret key is refused. */
async function isHuman(secret: string, token: unknown): Promise<boolean> {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const res = await fetch(VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, response: token }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json();
  if (data.success === true) return true;
  const codes: string[] = data['error-codes'] ?? [];
  if (codes.some((c) => c.endsWith('-input-secret') || c === 'internal-error')) throw new Error(codes.join(','));
  return false;
}

export async function handler(req: Request): Promise<Response> {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(origin) });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, origin);
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json(403, { error: 'origin_not_allowed' }, origin);

  const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!secret || !url || !serviceKey) {
    console.error('missing_configuration');
    return json(503, { error: 'unavailable' }, origin);
  }

  let body: { token?: unknown; report?: Record<string, unknown> } | null;
  try { body = await req.json(); } catch { body = null; }
  const report = body?.report;
  if (!report || typeof report.title !== 'string' || !report.title.trim()) {
    return json(400, { error: 'bad_request' }, origin);
  }

  try {
    if (!await isHuman(secret, body?.token)) return json(403, { error: 'not_verified' }, origin);
  } catch (err) {
    console.error('turnstile_failed', (err as Error)?.message);
    return json(503, { error: 'unavailable' }, origin);
  }

  try {
    const res = await fetch(`${url}/rest/v1/rpc/submit_report_checked`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_visitor_ip:   clientIp(req),
        p_title:        report.title,
        p_message_text: report.message_text ?? null,
        p_platform:     report.platform ?? null,
        p_category_id:  report.category_id ?? null,
        p_share_misp:   report.share_misp === true,
        p_signals:      Array.isArray(report.signals) ? report.signals : [],
      }),
    });
    const data = await res.json();
    if (res.ok) return json(200, { id: data }, origin);
    if (data?.code === 'PT429') return json(429, { error: data.message }, origin);
    console.error('submit_failed', res.status, data?.code);   // never the report itself
  } catch (err) {
    console.error('submit_failed', (err as Error)?.name);
  }
  return json(500, { error: 'failed' }, origin);
}

if (import.meta.main) Deno.serve(handler);
