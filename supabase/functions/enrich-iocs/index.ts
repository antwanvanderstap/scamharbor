const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

interface UrlhausResult {
  url:       string;
  status:    'threat' | 'clean' | 'unknown';
  threat:    string | null;
  tags:      string[];
  reference: string | null;
}

interface HostResult {
  host:      string;
  status:    'threat' | 'clean' | 'unknown';
  threat:    string | null;
  urlCount:  number;
  reference: string | null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS });
  }

  const { urls = [], hosts = [] } = await req.json();

  const [urlResults, hostResults] = await Promise.all([
    Promise.all(urls.slice(0, 10).map(checkUrl)),    // cap at 10 to respect rate limits
    Promise.all(hosts.slice(0, 10).map(checkHost))
  ]);

  return new Response(
    JSON.stringify({ urls: urlResults, hosts: hostResults }),
    { headers: { ...CORS, 'Content-Type': 'application/json' } }
  );
});

// URLhaus requires a free Auth-Key (https://auth.abuse.ch). Store it as the
// URLHAUS_AUTH_KEY secret; without it every lookup comes back 'unknown'.
function urlhausHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const key = Deno.env.get('URLHAUS_AUTH_KEY');
  if (key) headers['Auth-Key'] = key;
  return headers;
}

async function checkUrl(url: string): Promise<UrlhausResult> {
  try {
    const res = await fetch('https://urlhaus-api.abuse.ch/v1/url/', {
      method:  'POST',
      headers: urlhausHeaders(),
      body:    `url=${encodeURIComponent(url)}`
    });
    const data = await res.json();

    // Only an explicit 'ok' is a match. Anything else (no results, invalid
    // input, or an error such as a missing Auth-Key) must not read as a threat.
    if (data.query_status !== 'ok') {
      return { url, status: 'unknown', threat: null, tags: [], reference: null };
    }

    return {
      url,
      status:    'threat',
      threat:    data.threat ?? null,
      tags:      data.tags ?? [],
      reference: data.urlhaus_reference ?? null
    };
  } catch {
    return { url, status: 'unknown', threat: null, tags: [], reference: null };
  }
}

async function checkHost(host: string): Promise<HostResult> {
  try {
    const res = await fetch('https://urlhaus-api.abuse.ch/v1/host/', {
      method:  'POST',
      headers: urlhausHeaders(),
      body:    `host=${encodeURIComponent(host)}`
    });
    const data = await res.json();

    // Only an explicit 'ok' is a match. Anything else (no results, invalid
    // input, or an error such as a missing Auth-Key) must not read as a threat.
    if (data.query_status !== 'ok') {
      return { host, status: 'unknown', threat: null, urlCount: 0, reference: null };
    }

    return {
      host,
      status:    'threat',
      threat:    data.urls?.[0]?.threat ?? null,
      urlCount:  data.urls?.length ?? 0,
      reference: data.urlhaus_reference ?? null
    };
  } catch {
    return { host, status: 'unknown', threat: null, urlCount: 0, reference: null };
  }
}
