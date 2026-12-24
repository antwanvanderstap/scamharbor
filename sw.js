// Service worker. Its only job is the phone's Share menu: Android posts what
// someone shares to /share-target, and this catches it on the device, so the
// message never travels to a server. check.js picks it up and deletes it.
// Pages are deliberately not cached: visitors always get the current site.

const SHARE_CACHE = 'sh-shared';   // same name in check.js

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || url.origin !== self.location.origin || url.pathname !== '/share-target') return;
  e.respondWith(receiveShare(e.request));
});

async function receiveShare(request) {
  try {
    await caches.delete(SHARE_CACHE);   // anything an earlier share left behind
    const form = await request.formData();
    const cache = await caches.open(SHARE_CACHE);

    const file = form.getAll('file').find((f) => f instanceof File && f.size > 0);
    if (file) {
      await cache.put('/shared-file', new Response(file, {
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name || 'shared-file'),
        },
      }));
    }

    // Apps often repeat the same words in more than one field
    const parts = [];
    for (const name of ['title', 'text', 'url']) {
      const value = String(form.get(name) ?? '').trim();
      if (value && !parts.some((p) => p.includes(value))) parts.push(value);
    }
    const text = parts.filter((p, i) => !parts.some((q, j) => j !== i && q.includes(p))).join('\n\n');
    if (text) await cache.put('/shared-text', new Response(text));

    return Response.redirect(file || text ? '/check.html?shared=1' : '/check.html?shared=failed', 303);
  } catch (err) {
    console.error('Share error:', err);
    return Response.redirect('/check.html?shared=failed', 303);
  }
}
