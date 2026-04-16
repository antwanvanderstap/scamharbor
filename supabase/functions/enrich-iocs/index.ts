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

async function checkUrl(url: string): Promise<UrlhausResult> {
  try {
    const res = await fetch('https://urlhaus-api.abuse.ch/v1/url/', {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    `url=${encodeURIComponent(url)}`
    });
    const data = await res.json();

    if (data.query_status === 'no_results' || data.query_status === 'invalid_url') {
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
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    `host=${encodeURIComponent(host)}`
    });
    const data = await res.json();

    if (data.query_status === 'no_results' || data.query_status === 'invalid_host') {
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
