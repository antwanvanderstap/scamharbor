// Gives the daily visit totals to signed-in moderators and admins (admin.js).

import { getStore } from '@netlify/blobs';

const SUPABASE_URL = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const MAX_DAYS = 90;

const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export default async (req) => {
  const auth = req.headers.get('authorization') ?? '';
  const apikey = req.headers.get('apikey') ?? '';
  if (!/^Bearer \S+$/.test(auth) || !apikey) return reply({ error: 'Sign in first' }, 401);

  try {
    if (!(await isModerator({ Authorization: auth, apikey }))) return reply({ error: 'Not allowed' }, 403);

    const asked = parseInt(new URL(req.url).searchParams.get('days'), 10) || 30;
    const count = Math.min(Math.max(asked, 1), MAX_DAYS);
    const store = getStore({ name: 'visit-totals', consistency: 'strong' });
    const dates = Array.from({ length: count }, (_, i) =>
      new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
    const days = await Promise.all(dates.map(async (date) =>
      ({ date, ...(await store.get(date, { type: 'json' })) })));
    return reply({ days });
  } catch (err) {
    console.error('Visit totals failed:', err?.message);
    return reply({ error: 'Could not load the totals' }, 502);
  }
};

// Supabase checks the token, and its access rules decide which profile it can read.
async function isModerator(headers) {
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
  if (!userRes.ok) return false;
  const { id } = await userRes.json();
  if (!id) return false;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(id)}`, { headers });
  if (!res.ok) return false;
  const [profile] = await res.json();
  return ['moderator', 'admin'].includes(profile?.role);
}

export const config = { path: '/api/visits', method: 'GET' };
