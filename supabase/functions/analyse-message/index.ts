import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

const SIGNAL_LABELS = [
  'Urgency',
  'Credential theft',
  'Account threat',
  'Money request',
  'Impersonation',
  'Off-platform pressure',
  'Too good to be true',
  'Link manipulation',
  'Personal data request',
  'Isolation tactic',
  'Unsolicited contact',
  'Appearance flattery',
  'Predatory financial offer',
  'Delivery scam'
];

const CATEGORIES = [
  'Account takeover',
  'Fake business outreach',
  'Payment fraud',
  'Support impersonation',
  'Relationship manipulation',
  'Crypto giveaway scam'
];

interface AnalysisResult {
  risk:        'high' | 'medium' | 'low';
  signals:     string[];
  category:    string | null;
  reasoning:   string;
  confidence:  'high' | 'medium' | 'low';
  rule_hits?:  RuleHit[];
}

interface RuleHit {
  type:   'observable' | 'pattern';
  label:  string;
  value?: string;
}

interface SignalPattern {
  regex:        string;
  signal_label: string;
  risk_weight:  number;
}

interface KnownObservable {
  type:  string;
  value: string;
  label: string;
}

function extractObservableValues(text: string): Record<string, string[]> {
  const lower = text.toLowerCase();
  return {
    phone:  (text.match(/(?:\+|00)?[\d\s\-().]{7,20}/g) ?? []).map(s => s.replace(/\s/g, '')),
    domain: (lower.match(/(?:https?:\/\/)?([a-z0-9-]+\.[a-z]{2,})/g) ?? []).map(s => s.replace(/^https?:\/\//, '')),
    email:  (lower.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) ?? []),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS });
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not set' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }

  const { text, messageType } = await req.json();
  if (!text?.trim()) {
    return new Response(JSON.stringify({ error: 'No text provided' }), {
      status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }

  // ── 1. Query curated rules from Supabase ────────────────────────────────────
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const db = createClient(supabaseUrl, supabaseKey);

  const [{ data: patterns }, { data: observables }] = await Promise.all([
    db.from('signal_patterns').select('regex, signal_label, risk_weight').eq('enabled', true),
    db.from('known_observables').select('type, value, label'),
  ]);

  // ── 2. Evaluate regex patterns ──────────────────────────────────────────────
  const ruleHits: RuleHit[] = [];
  let ruleRiskWeight = 0;

  for (const p of (patterns as SignalPattern[] ?? [])) {
    try {
      if (new RegExp(p.regex, 'i').test(text)) {
        ruleHits.push({ type: 'pattern', label: p.signal_label });
        ruleRiskWeight += p.risk_weight;
      }
    } catch { /* skip malformed regex */ }
  }

  // ── 3. Match known observables ──────────────────────────────────────────────
  const extracted = extractObservableValues(text);
  let observableHit = false;

  for (const obs of (observables as KnownObservable[] ?? [])) {
    const candidates = extracted[obs.type as keyof typeof extracted] ?? [];
    if (candidates.some(v => v.includes(obs.value) || obs.value.includes(v))) {
      ruleHits.push({ type: 'observable', label: obs.label, value: obs.value });
      observableHit = true;
    }
  }

  // ── 4. Build prompt context from rule hits ──────────────────────────────────
  const ruleContext = ruleHits.length > 0
    ? `\n\nPre-screening found these matches before your analysis — treat them as confirmed signals:\n${
        ruleHits.map(h => `- ${h.label}${h.value ? ` (matched: ${h.value})` : ''}`).join('\n')
      }`
    : '';

  const prompt = `You are a scam detection expert helping everyday people identify social engineering attacks.

Analyse the following message and return a JSON object with these exact fields:
- risk: "high", "medium", or "low"
- signals: array of matched signal labels from this list only: ${JSON.stringify(SIGNAL_LABELS)}
- category: one of ${JSON.stringify(CATEGORIES)}, or null if none fits
- reasoning: one or two plain-language sentences explaining your assessment (no jargon, written for a non-technical person)
- confidence: "high", "medium", or "low" — how confident you are in the risk assessment

Risk level guide:
- high: clear scam with multiple indicators; person should not respond
- medium: suspicious patterns present; person should verify independently before acting
- low: no meaningful scam signals detected
${ruleContext}
Message type: ${messageType ?? 'unknown'}
Message:
"""
${text.slice(0, 4000)}
"""

Respond with only the JSON object, no markdown, no explanation outside the JSON.`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
        'content-type':      'application/json'
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 512,
        messages:   [{ role: 'user', content: prompt }]
      })
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Anthropic API error ${res.status}: ${err}`);
    }

    const data = await res.json();
    const raw  = data.content?.[0]?.text ?? '';

    let result: AnalysisResult;
    try {
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      result = JSON.parse(cleaned);
    } catch {
      throw new Error(`Could not parse Claude response: ${raw}`);
    }

    // Observable hit always forces high risk, regardless of Claude's assessment
    if (observableHit) {
      result.risk = 'high';
      result.confidence = 'high';
    }

    // Merge rule-matched signals into Claude's signal list (deduplicated)
    const ruleSignals = ruleHits.map(h => h.label).filter(l => SIGNAL_LABELS.includes(l));
    result.signals = [...new Set([...result.signals, ...ruleSignals])];

    result.rule_hits = ruleHits.length > 0 ? ruleHits : undefined;

    return new Response(JSON.stringify(result), {
      headers: { ...CORS, 'Content-Type': 'application/json' }
    });

  } catch (err) {
    console.error('analyse-message error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 502,
      headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }
});
