// ─────────────────────────────────────────────────────────────────────────────
// ioc-feed — public, machine-readable list of community indicators
//
//   GET /functions/v1/ioc-feed?format=json|csv|txt&type=url,domain,ip,email,phone
//
// Serves the same data as iocs.html: indicators attached to reports that a
// moderator approved and the submitter agreed to share with the community.
// It reads with the anon key, so row-level security applies here too.
//
// Deploy with --no-verify-jwt so tools can fetch it without an API key:
//   npx supabase functions deploy ioc-feed --no-verify-jwt --project-ref <ref>
// ─────────────────────────────────────────────────────────────────────────────

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const TYPES = ['url', 'domain', 'ip', 'email', 'phone'];
const SEVERITY_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2 };
const PAGE_SIZE = 1000;
const MAX_PAGES = 5;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

interface Row {
  type: string;
  value: string;
  reports: { id: number; severity: string; submitted_at: string; categories: { name: string } | null } | null;
}

export interface Indicator {
  type: string;
  value: string;
  severity: string;
  categories: string[];
  report_count: number;
  first_seen: string | null;
  last_seen: string | null;
}

// ── Cleaning and grouping (kept in step with iocs.js) ─────────────────────────

const IPV4_RX = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
const DOMAIN_RX = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const EMAIL_RX = /^[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/;
const PHONE_RX = /^\+?[\d\s().-]{7,24}$/;

function isPublicIp(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) || (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31));
}

export function cleanIndicator(type: string, raw: unknown): { type: string; value: string; key: string } | null {
  const value = String(raw ?? '').trim();
  if (!value || value.length > 2000) return null;
  const lower = value.toLowerCase();

  switch (type) {
    case 'url': {
      let u: URL;
      try { u = new URL(value); } catch { return null; }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return { type, value, key: `url|${value}` };
    }
    case 'domain':
      // Hostnames pulled out of links are sometimes bare IP addresses
      if (IPV4_RX.test(lower)) return cleanIndicator('ip', lower);
      return DOMAIN_RX.test(lower) ? { type, value: lower, key: `domain|${lower}` } : null;
    case 'ip':
      return IPV4_RX.test(lower) && isPublicIp(lower) ? { type, value: lower, key: `ip|${lower}` } : null;
    case 'email':
      return EMAIL_RX.test(lower) ? { type, value: lower, key: `email|${lower}` } : null;
    case 'phone': {
      const digits = value.replace(/\D/g, '');
      if (!PHONE_RX.test(value) || digits.length < 7 || digits.length > 15) return null;
      return { type, value, key: `phone|${digits}` };
    }
    default:
      return null;
  }
}

export function groupIndicators(rows: Row[]): Indicator[] {
  const byKey = new Map<string, Indicator & { reportIds: Set<number> }>();
  for (const row of rows) {
    const clean = cleanIndicator(row.type, row.value);
    const report = row.reports;
    if (!clean || !report) continue;

    let entry = byKey.get(clean.key);
    if (!entry) {
      entry = { type: clean.type, value: clean.value, severity: 'low', categories: [], report_count: 0, first_seen: null, last_seen: null, reportIds: new Set() };
      byKey.set(clean.key, entry);
    }
    if (entry.reportIds.has(report.id)) continue;
    entry.reportIds.add(report.id);

    const severity = report.severity in SEVERITY_ORDER ? report.severity : 'medium';
    if (SEVERITY_ORDER[severity] > SEVERITY_ORDER[entry.severity]) entry.severity = severity;
    const category = report.categories?.name;
    if (category && !entry.categories.includes(category)) entry.categories.push(category);
    const day = String(report.submitted_at ?? '').slice(0, 10);
    if (day) {
      if (!entry.first_seen || day < entry.first_seen) entry.first_seen = day;
      if (!entry.last_seen || day > entry.last_seen) entry.last_seen = day;
    }
  }

  return [...byKey.values()]
    .map(({ reportIds, ...rest }) => ({ ...rest, report_count: reportIds.size }))
    .sort((a, b) => (b.last_seen ?? '').localeCompare(a.last_seen ?? '') || a.value.localeCompare(b.value));
}

// ── Output formats ────────────────────────────────────────────────────────────

const CSV_COLUMNS = ['type', 'value', 'severity', 'categories', 'report_count', 'first_seen', 'last_seen'] as const;

export function toCsv(list: Indicator[]): string {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = list.map((i) => CSV_COLUMNS.map((c) => cell(c === 'categories' ? i.categories.join('; ') : i[c])).join(','));
  return [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
}

export function toText(list: Indicator[], generatedAt: string): string {
  return [
    '# Scam Harbor community indicators (moderator approved)',
    `# Generated ${generatedAt} — ${list.length} entries`,
    ...list.map((i) => i.value),
  ].join('\n') + '\n';
}

// ── Database ──────────────────────────────────────────────────────────────────

async function fetchRows(types: string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({
      select: 'type,value,reports!inner(id,severity,submitted_at,categories(name))',
      type: `in.(${types.join(',')})`,
      'reports.confidence': 'eq.moderator_confirmed',
      'reports.share_community': 'eq.true',
      order: 'id.desc',
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    });
    const res = await fetch(`${SUPABASE_URL}/rest/v1/attributes?${query}`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    });
    if (!res.ok) throw new Error(`db_${res.status}`);
    const batch: Row[] = await res.json();
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return rows;
}

// ── Handler ───────────────────────────────────────────────────────────────────

function respond(status: number, body: string, contentType: string): Response {
  return new Response(body, {
    status,
    headers: {
      ...CORS,
      'Content-Type': `${contentType}; charset=utf-8`,
      'Cache-Control': status === 200 ? 'public, max-age=300' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'GET') return respond(405, JSON.stringify({ error: 'method_not_allowed' }), 'application/json');

  const params = new URL(req.url).searchParams;
  const format = (params.get('format') ?? 'json').toLowerCase();
  if (!['json', 'csv', 'txt'].includes(format)) {
    return respond(400, JSON.stringify({ error: 'unknown_format', allowed: ['json', 'csv', 'txt'] }), 'application/json');
  }

  const requested = (params.get('type') ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (requested.some((t) => !TYPES.includes(t))) {
    return respond(400, JSON.stringify({ error: 'unknown_type', allowed: TYPES }), 'application/json');
  }
  const types = requested.length ? requested : TYPES;

  let indicators: Indicator[];
  try {
    // A stored "domain" can turn out to be an IP address, so filter again after cleaning
    const stored = types.includes('ip') && !types.includes('domain') ? [...types, 'domain'] : types;
    indicators = groupIndicators(await fetchRows(stored)).filter((i) => types.includes(i.type));
  } catch (err) {
    console.error('ioc_feed_failed', (err as Error)?.message ?? 'error');
    return respond(502, JSON.stringify({ error: 'feed_unavailable' }), 'application/json');
  }

  const generatedAt = new Date().toISOString();
  if (format === 'csv') return respond(200, toCsv(indicators), 'text/csv');
  if (format === 'txt') return respond(200, toText(indicators, generatedAt), 'text/plain');
  return respond(200, JSON.stringify({
    source: 'Scam Harbor community reports (moderator approved)',
    generated_at: generatedAt,
    count: indicators.length,
    indicators,
  }), 'application/json');
}

// SH_TEST is only set by the local test harness.
if (!Deno.env.get('SH_TEST')) Deno.serve(handler);
