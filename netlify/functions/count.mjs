// Visit counter. Adds one to a few daily totals and keeps nothing else.
//
// privacy.html promises this: no IP address, browser details, identifier, time
// of day or record of a single visit may be stored or logged here. Each total is
// separate, so a page can't be linked to a country or a referring site.

import { getStore } from '@netlify/blobs';

const ORIGINS = new Set(['https://scamharbor.com', 'https://www.scamharbor.com']);

// Only these can be counted, so nothing a visitor typed can end up in the totals.
// A new public page has to be added here.
const PAGES = new Set([
  '/', '/about', '/check', '/guides', '/help', '/iocs', '/privacy', '/reports',
  '/patterns/advance-fee-fraud', '/patterns/caller-id-spoofing', '/patterns/domain-tricks',
  '/patterns/emotion-attack-surface', '/patterns/impersonation', '/patterns/one-time-codes',
  '/patterns/padlock-myth', '/patterns/relationship-grooming', '/patterns/urgency',
]);
const ACTIONS = new Set(['message-checked', 'report-sent']);

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python/i;
const HOST = /^(?=.{4,100}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const MAX_REFERRERS = 200;   // per day; the rest are counted as "other"
const MAX_TRIES = 10;

const done = () => new Response(null, { status: 204 });

export default async (req, context) => {
  if (!ORIGINS.has(req.headers.get('origin'))) return done();
  if (BOT.test(req.headers.get('user-agent') ?? 'bot')) return done();

  let hit;
  try {
    const body = await req.text();
    if (body.length > 500) return done();
    hit = JSON.parse(body);
  } catch { return done(); }

  const isPage = PAGES.has(hit?.page);
  if (!isPage && !ACTIONS.has(hit?.action)) return done();

  // context.geo is Netlify's own lookup. Only the country code is used.
  const code = context.geo?.country?.code;
  const country = /^[A-Z]{2}$/.test(code ?? '') ? code : 'unknown';

  try {
    const saved = await addToToday((day) => {
      if (!isPage) { bump(day.actions, hit.action); return; }
      bump(day.pages, hit.page);
      if (hit.arrived !== true) return;   // came from another page on this site
      day.visits += 1;
      bump(day.countries, country);
      bump(day.referrers, referrerName(hit.from, day.referrers));
    });
    if (!saved) console.warn('Visit not counted: too many at once');
  } catch (err) {
    console.error('Visit not counted:', err?.message);
  }
  return done();
};

function referrerName(from, known) {
  if (!from) return 'direct';
  const host = String(from).toLowerCase().replace(/^www\./, '');
  if (!HOST.test(host)) return 'other';
  return known[host] || Object.keys(known).length < MAX_REFERRERS ? host : 'other';
}

function bump(totals, key) { totals[key] = (totals[key] ?? 0) + 1; }

// Two visits can arrive together. The write only succeeds if the totals haven't
// changed since they were read; otherwise read them again and retry.
async function addToToday(change) {
  const store = getStore({ name: 'visit-totals', consistency: 'strong' });
  const key = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < MAX_TRIES; i++) {
    const current = await store.getWithMetadata(key, { type: 'json' });
    const day = current?.data ?? { visits: 0, pages: {}, actions: {}, referrers: {}, countries: {} };
    change(day);
    const { modified } = await store.setJSON(key, day,
      current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
    if (modified) return true;
    await new Promise((r) => setTimeout(r, Math.random() * 50 * (i + 1)));
  }
  return false;
}

export const config = {
  path: '/api/count',
  method: 'POST',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
