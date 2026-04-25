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
  risk:       'high' | 'medium' | 'low';
  signals:    string[];
  category:   string | null;
  reasoning:  string;
  confidence: 'high' | 'medium' | 'low';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS });
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not set' }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }

  const { text, messageType } = await req.json();
  if (!text?.trim()) {
    return new Response(JSON.stringify({ error: 'No text provided' }), {
      status: 400,
      headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }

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
