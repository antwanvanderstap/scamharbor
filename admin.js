const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';

let _db = null;
function getDb() {
  if (!_db) _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return _db;
}

let currentUser = null;
let activeTab   = 'unreviewed';
const msgStore  = new Map(); // id → full message text (avoids large data-* attributes)

// ── Bootstrap ──────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await getDb().auth.getSession();

  getDb().auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN') {
      currentUser = session.user;
      await gateAndLoad();
    } else if (event === 'SIGNED_OUT') {
      currentUser = null;
      renderLogin();
    }
  });

  if (session?.user) {
    currentUser = session.user;
    await gateAndLoad();
  } else {
    renderLogin();
  }
});

// ── Auth gate ──────────────────────────────────────────────────────────────────

async function gateAndLoad() {
  const { data: profile } = await getDb()
    .from('profiles')
    .select('role')
    .eq('id', currentUser.id)
    .single();

  if (!profile || !['moderator', 'admin'].includes(profile.role)) {
    renderAccessDenied();
    return;
  }

  renderTopbarUser();
  await loadQueue();
}

// ── Topbar ─────────────────────────────────────────────────────────────────────

function renderTopbarUser() {
  document.getElementById('topbar-right').innerHTML = `
    <div style="display:flex;align-items:center;gap:0.75rem">
      <span style="font-size:0.82rem;color:var(--muted)">${esc(currentUser.email)}</span>
      <button class="button button-secondary" style="min-height:36px;padding:0 0.85rem;font-size:0.82rem" id="signout-btn">Sign out</button>
    </div>
  `;
  document.getElementById('signout-btn').addEventListener('click', () => getDb().auth.signOut());
}

// ── Login ──────────────────────────────────────────────────────────────────────

function renderLogin() {
  document.getElementById('topbar-right').innerHTML = '';
  document.getElementById('main-content').innerHTML = `
    <section class="section">
      <div class="login-gate">
        <p class="eyebrow">Moderator access</p>
        <h2>Sign in to continue</h2>
        <p class="hero-text" style="font-size:0.9rem;margin:0.5rem 0 0;line-height:1.55">
          Only moderators and admins can access the review queue.
        </p>
        <form id="login-form" class="login-form" novalidate>
          <label class="submit-label">
            Email
            <input id="login-email" type="email" class="submit-input" placeholder="you@example.com" autocomplete="email" />
          </label>
          <label class="submit-label">
            Password
            <input id="login-password" type="password" class="submit-input" placeholder="••••••••" autocomplete="current-password" />
          </label>
          <p id="login-error" class="submit-error" aria-live="polite" style="min-height:1.2em;margin:0"></p>
          <button type="submit" class="button button-primary" id="login-btn">Sign in</button>
        </form>
      </div>
    </section>
  `;

  document.getElementById('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn   = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    btn.disabled    = true;
    btn.textContent = 'Signing in…';
    errEl.textContent = '';

    const { error } = await getDb().auth.signInWithPassword({
      email:    document.getElementById('login-email').value.trim(),
      password: document.getElementById('login-password').value,
    });

    if (error) {
      errEl.textContent = error.message;
      btn.disabled    = false;
      btn.textContent = 'Sign in';
    }
    // Success handled by onAuthStateChange → gateAndLoad
  });
}

function renderAccessDenied() {
  document.getElementById('main-content').innerHTML = `
    <section class="section" style="text-align:center;padding:3rem 1.8rem">
      <p class="eyebrow" style="margin-bottom:0.5rem">Access denied</p>
      <h2>Moderator role required</h2>
      <p style="color:var(--muted);margin:0.75rem auto 1.5rem;max-width:42ch;line-height:1.6">
        Your account doesn't have moderation access. Contact an admin to request elevated access.
      </p>
      <button class="button button-secondary" id="denied-signout">Sign out</button>
    </section>
  `;
  document.getElementById('denied-signout').addEventListener('click', () => getDb().auth.signOut());
}

// ── Queue ──────────────────────────────────────────────────────────────────────

async function loadQueue() {
  document.getElementById('main-content').innerHTML = `
    <section class="section">
      <p style="color:var(--muted);font-size:0.9rem">Loading queue…</p>
    </section>
  `;

  const { data: reports, error } = await getDb()
    .from('reports')
    .select(`
      id, title, message_text, platform, severity, confidence, submitted_at,
      categories ( name ),
      signals    ( label ),
      attributes ( id, type, value, context )
    `)
    .in('confidence', ['unreviewed', 'community_confirmed'])
    .order('submitted_at', { ascending: true });

  if (error) {
    document.getElementById('main-content').innerHTML = `
      <section class="section">
        <p class="submit-error">Failed to load queue: ${esc(error.message)}</p>
        <button class="button button-secondary" style="margin-top:1rem" onclick="loadQueue()">Retry</button>
      </section>
    `;
    return;
  }

  msgStore.clear();
  for (const r of (reports || [])) {
    if (r.message_text) msgStore.set(r.id, r.message_text);
  }

  const unreviewed = (reports || []).filter(r => r.confidence === 'unreviewed');
  const community  = (reports || []).filter(r => r.confidence === 'community_confirmed');
  renderQueueShell(unreviewed, community);
}

function renderQueueShell(unreviewed, community) {
  const active = activeTab === 'unreviewed' ? unreviewed : community;

  document.getElementById('main-content').innerHTML = `
    <section class="section">
      <div class="queue-stats">
        <div class="queue-stat">
          <span class="queue-stat-num" id="stat-unreviewed">${unreviewed.length}</span>
          <span class="queue-stat-label">Unreviewed</span>
        </div>
        <div class="queue-stat">
          <span class="queue-stat-num" id="stat-community">${community.length}</span>
          <span class="queue-stat-label">Community confirmed</span>
        </div>
      </div>

      <div class="queue-tabs" role="tablist">
        <button class="queue-tab ${activeTab === 'unreviewed' ? 'active' : ''}"
                data-tab="unreviewed" role="tab" aria-selected="${activeTab === 'unreviewed'}">
          Unreviewed
          <span class="queue-tab-count" id="tab-count-unreviewed">${unreviewed.length}</span>
        </button>
        <button class="queue-tab ${activeTab === 'community_confirmed' ? 'active' : ''}"
                data-tab="community_confirmed" role="tab" aria-selected="${activeTab === 'community_confirmed'}">
          Community confirmed
          <span class="queue-tab-count" id="tab-count-community">${community.length}</span>
        </button>
        <button class="queue-tab ${activeTab === 'known' ? 'active' : ''}"
                data-tab="known" role="tab" aria-selected="${activeTab === 'known'}">
          Known bad indicators
          <span class="queue-tab-count" id="tab-count-known">–</span>
        </button>
        <button class="queue-tab ${activeTab === 'visits' ? 'active' : ''}"
                data-tab="visits" role="tab" aria-selected="${activeTab === 'visits'}">
          Visits
        </button>
      </div>

      <div id="report-list" aria-live="polite">
        ${['known', 'visits'].includes(activeTab) ? '' : cardList(active)}
      </div>
    </section>
  `;

  document.querySelectorAll('.queue-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      const list = activeTab === 'unreviewed' ? unreviewed : community;
      document.querySelectorAll('.queue-tab').forEach(t => {
        const on = t.dataset.tab === activeTab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on);
      });
      if (activeTab === 'known') { renderKnownPanel(); return; }
      if (activeTab === 'visits') { renderVisitsPanel(); return; }
      document.getElementById('report-list').innerHTML = cardList(list);
      bindHandlers();
    });
  });

  bindHandlers();
  loadKnown().then(() => { if (activeTab === 'known') renderKnownPanel(); });
  if (activeTab === 'visits') renderVisitsPanel();
}

function cardList(reports) {
  if (!reports.length) {
    return '<p style="color:var(--muted);padding:0.75rem 0;font-size:0.9rem">No reports in this queue.</p>';
  }
  return reports.map(reportCard).join('');
}

// ── Visits ─────────────────────────────────────────────────────────────────────
// Daily totals from netlify/functions/visits.mjs. Days are in UTC.

async function renderVisitsPanel() {
  const panel = document.getElementById('report-list');
  panel.innerHTML = '<p class="known-hint">Loading visits…</p>';

  let days, message;
  try {
    const { data: { session } } = await getDb().auth.getSession();
    const res = await fetch('/api/visits?days=30', {
      headers: { Authorization: `Bearer ${session?.access_token}`, apikey: SUPABASE_ANON_KEY },
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    days = body.days;
  } catch (err) {
    message = err.message;
  }
  if (activeTab !== 'visits') return;   // another tab was opened meanwhile
  if (!days) {
    panel.innerHTML = `<p class="submit-error">Failed to load visits: ${esc(message)}</p>`;
    return;
  }

  const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
  const totals = (field) => {
    const all = {};
    for (const d of days) for (const [k, n] of Object.entries(d[field] ?? {})) all[k] = (all[k] ?? 0) + n;
    return Object.entries(all).sort((a, b) => b[1] - a[1]);
  };
  const table = (title, heads, rows) => `
    <h3>${title}</h3>
    ${rows.length ? `<table class="visits-table">
      <thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>` : '<p class="known-hint">Nothing counted yet.</p>'}`;

  panel.innerHTML = `
    <p class="known-hint">Last 30 days. A visit is someone arriving from another site or directly; a page view is every page opened.</p>
    ${table('Pages', ['Page', 'Views'], totals('pages'))}
    ${table('Actions', ['Action', 'Times'], totals('actions'))}
    ${table('Came from', ['Site', 'Visits'], totals('referrers').slice(0, 25))}
    ${table('Countries', ['Country', 'Visits'], totals('countries'))}
    ${table('Per day', ['Date (UTC)', 'Visits', 'Page views'],
      days.filter(d => d.pages).map(d => [d.date, d.visits, sum(d.pages)]))}
  `;
}

// ── Known bad indicators ───────────────────────────────────────────────────────
// Curated exact-match list (known_observables). A message containing one of
// these is rated high risk straight away, without an AI call.

const KNOWN_TYPES = { domain: 'Domain', email: 'Email', phone: 'Phone', url: 'Link' };
let knownItems = [];
let knownLoadError = null;

async function loadKnown() {
  const { data, error } = await getDb()
    .from('known_observables')
    .select('id, type, value, label, source, created_at')
    .order('created_at', { ascending: false });
  knownLoadError = error?.message ?? null;
  knownItems = data || [];
  updateKnownCount();
}

function updateKnownCount() {
  const el = document.getElementById('tab-count-known');
  if (el) el.textContent = knownLoadError ? '!' : knownItems.length;
}

/** Puts a typed value into the exact form the checker matches against. */
function normaliseKnown(type, raw) {
  let v = String(raw).trim().toLowerCase();
  if (!v) return { error: 'Enter a value.' };

  if (type === 'domain') {
    v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0];
    v = v.split('@').pop().replace(/:\d+$/, '').replace(/^www\./, '').replace(/\.$/, '');
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(v)) return { error: 'That is not a valid domain, e.g. example.com.' };
  } else if (type === 'email') {
    if (!/^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(v)) return { error: 'That is not a valid email address.' };
  } else if (type === 'phone') {
    const digits = v.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return { error: 'A phone number needs 7 to 15 digits.' };
    v = (v.startsWith('+') ? '+' : '') + digits;
  } else if (type === 'url') {
    let u;
    try { u = new URL(v); } catch { return { error: 'Enter a full link starting with http:// or https://.' }; }
    if (!['http:', 'https:'].includes(u.protocol)) return { error: 'Enter a full link starting with http:// or https://.' };
    if (u.pathname === '/' && !u.search) return { error: 'That link is just a site address. Add it as a Domain instead.' };
    v = v.split('#')[0];
  } else {
    return { error: 'Unknown type.' };
  }
  return { value: v };
}

function knownItemHTML(k) {
  const added = k.created_at ? new Date(k.created_at).toLocaleDateString() : '';
  return `
    <li class="known-item" id="known-${k.id}">
      <span class="ioc-type-label">${esc(KNOWN_TYPES[k.type] ?? k.type)}</span>
      <span class="mod-ioc-tag">${esc(k.value)}</span>
      <span class="known-item-label">${esc(k.label)}</span>
      <span class="known-item-meta">${esc([k.source, added].filter(Boolean).join(' · '))}</span>
      <button class="mod-ioc-remove" type="button" data-known="${k.id}" aria-label="Remove ${esc(k.value)}" title="Remove from the list">&#x2715;</button>
    </li>`;
}

function renderKnownPanel() {
  const host = document.getElementById('report-list');
  if (!host) return;

  host.innerHTML = `
    <form id="known-form" class="known-form" novalidate>
      <label class="submit-label">
        Type
        <select id="known-type" class="submit-input">
          ${Object.entries(KNOWN_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
        </select>
      </label>
      <label class="submit-label">
        Value
        <input id="known-value" type="text" class="submit-input" placeholder="sendgrit.com" autocomplete="off" spellcheck="false" />
      </label>
      <label class="submit-label">
        Reason shown to visitors
        <input id="known-label" type="text" class="submit-input" maxlength="120" placeholder="Lookalike of sendgrid.com" />
      </label>
      <button type="submit" class="button button-primary" id="known-add-btn" style="min-height:44px">Add</button>
    </form>
    <p class="known-hint">
      Any checked message containing one of these is rated high risk immediately, with no AI call.
      A domain also matches its subdomains and email addresses at that domain, so never add a shared
      provider such as gmail.com.
    </p>
    <p id="known-status" class="known-status" aria-live="polite"></p>
    ${knownLoadError
      ? `<p class="submit-error">Failed to load the list: ${esc(knownLoadError)}</p>`
      : `<ul class="known-list" id="known-list">${knownItems.map(knownItemHTML).join('')}</ul>
         ${knownItems.length ? '' : '<p id="known-empty" style="color:var(--muted);font-size:0.9rem">Nothing on the list yet.</p>'}`}
  `;

  document.getElementById('known-form').addEventListener('submit', addKnown);
  host.querySelectorAll('[data-known]').forEach(bindKnownRemove);
}

function bindKnownRemove(btn) {
  btn.addEventListener('click', () => removeKnown(parseInt(btn.dataset.known)));
}

function setKnownStatus(msg, ok) {
  const el = document.getElementById('known-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = ok ? 'var(--teal)' : 'var(--accent-strong)';
}

async function addKnown(e) {
  e.preventDefault();
  const type  = document.getElementById('known-type').value;
  const label = document.getElementById('known-label').value.trim();
  const { value, error: invalid } = normaliseKnown(type, document.getElementById('known-value').value);
  if (invalid) { setKnownStatus(invalid, false); return; }
  if (!label)  { setKnownStatus('Add a short reason. Visitors see it when this indicator matches.', false); return; }

  const btn = document.getElementById('known-add-btn');
  btn.disabled = true;
  const { data, error } = await getDb()
    .from('known_observables')
    .insert({ type, value, label, source: 'manual', added_by: currentUser.id })
    .select('id, type, value, label, source, created_at')
    .single();
  btn.disabled = false;

  if (error) {
    setKnownStatus(error.code === '23505' ? `${value} is already on the list.` : `Error: ${error.message}`, false);
    return;
  }

  knownItems.unshift(data);
  updateKnownCount();
  document.getElementById('known-empty')?.remove();
  const list = document.getElementById('known-list');
  list.insertAdjacentHTML('afterbegin', knownItemHTML(data));
  bindKnownRemove(list.querySelector(`#known-${data.id} [data-known]`));
  document.getElementById('known-value').value = '';
  document.getElementById('known-label').value = '';
  setKnownStatus(`Added ${value}.`, true);
}

async function removeKnown(id) {
  const item = knownItems.find(k => k.id === id);
  if (!item || !confirm(`Remove ${item.value} from the known bad list?`)) return;

  const row = document.getElementById(`known-${id}`);
  const btn = row?.querySelector('button');
  if (btn) btn.disabled = true;

  const { data, error } = await getDb()
    .from('known_observables')
    .delete()
    .eq('id', id)
    .select('id');

  if (error || !data?.length) {
    if (btn) btn.disabled = false;
    setKnownStatus(error ? `Error: ${error.message}` : `Could not remove ${item.value}.`, false);
    return;
  }

  knownItems = knownItems.filter(k => k.id !== id);
  updateKnownCount();
  row?.remove();
  setKnownStatus(`Removed ${item.value}.`, true);
}

// ── Report card ────────────────────────────────────────────────────────────────

function reportCard(r) {
  const platform = r.platform
    ? `<span class="pill">${esc(r.platform)}</span>`
    : '';
  const category = r.categories?.name
    ? `<span class="pill" style="background:rgba(212,82,34,0.1);color:var(--accent-strong)">${esc(r.categories.name)}</span>`
    : '';

  const signals = (r.signals || [])
    .map(s => `<span class="badge">${esc(s.label)}</span>`)
    .join('');

  // Every indicator is listed so nothing gets published unseen; each can be removed
  const iocsByType = {};
  for (const a of (r.attributes || [])) {
    (iocsByType[a.type] ??= []).push(a);
  }
  const iocRows = Object.entries(iocsByType).map(([type, items]) => `
    <div class="ioc-row">
      <span class="ioc-type-label">${esc(type)}</span>
      ${items.map(a => `
        <span class="mod-ioc-tag" id="ioc-${a.id}">
          ${esc(a.value)}${a.context && a.context !== 'auto-extracted' ? ` <span class="mod-ioc-context">${esc(a.context)}</span>` : ''}
          <button class="mod-ioc-remove" type="button" data-ioc="${a.id}" data-report="${r.id}" aria-label="Remove ${esc(a.value)}" title="Remove this indicator">&#x2715;</button>
        </span>`).join('')}
    </div>`).join('');

  const full      = msgStore.get(r.id) ?? '';
  const truncated = full.length > 300;
  const preview   = truncated ? full.slice(0, 300) : full;

  const msgBlock = full
    ? `<div class="mod-message">
        <p class="mod-message-text" id="msg-${r.id}">${esc(preview)}${truncated ? '…' : ''}</p>
        ${truncated ? `<button class="mod-expand-btn" data-id="${r.id}" data-expanded="false">Show full message</button>` : ''}
       </div>`
    : `<p class="mod-no-text">(No message text submitted)</p>`;

  const sev    = r.severity || 'medium';
  const sevBtns = ['low', 'medium', 'high'].map(s =>
    `<button class="sev-btn sev-${s}${s === sev ? ' active' : ''}" data-sev="${s}" data-report="${r.id}">
      ${s[0].toUpperCase() + s.slice(1)}
     </button>`).join('');

  return `
    <div class="mod-card" id="card-${r.id}">
      <div class="mod-card-header">
        <div class="mod-card-meta">
          <span class="mod-report-id">#${r.id}</span>
          ${platform}${category}
        </div>
        <span class="mod-submitted">${timeAgo(r.submitted_at)}</span>
      </div>

      <h3 class="mod-card-title">${esc(r.title)}</h3>

      ${msgBlock}

      ${signals  ? `<div class="report-tags">${signals}</div>`  : ''}
      ${iocRows  ? `<div class="mod-iocs">${iocRows}</div>`     : ''}

      <div class="mod-actions">
        <div class="mod-severity">
          <span class="mod-severity-label">Severity</span>
          <div class="sev-group" role="group" aria-label="Severity">${sevBtns}</div>
        </div>
        <div class="mod-btns">
          <button class="button mod-dismiss-btn" data-id="${r.id}">Dismiss</button>
          <button class="button button-primary mod-approve-btn" data-id="${r.id}" data-sev="${sev}">Approve</button>
        </div>
      </div>

      <p class="mod-card-status" id="status-${r.id}" aria-live="polite"></p>
    </div>
  `;
}

// ── Event binding ──────────────────────────────────────────────────────────────

function bindHandlers() {
  document.querySelectorAll('.sev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = document.getElementById(`card-${btn.dataset.report}`);
      card.querySelectorAll('.sev-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const approveBtn = card.querySelector('.mod-approve-btn');
      if (approveBtn) approveBtn.dataset.sev = btn.dataset.sev;
    });
  });

  document.querySelectorAll('.mod-expand-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id       = parseInt(btn.dataset.id);
      const expanded = btn.dataset.expanded === 'true';
      const msgEl    = document.getElementById(`msg-${id}`);
      const full     = msgStore.get(id) ?? '';
      if (expanded) {
        msgEl.textContent    = full.slice(0, 300) + '…';
        btn.textContent      = 'Show full message';
        btn.dataset.expanded = 'false';
      } else {
        msgEl.textContent    = full;
        btn.textContent      = 'Show less';
        btn.dataset.expanded = 'true';
      }
    });
  });

  document.querySelectorAll('.mod-ioc-remove').forEach(btn => {
    btn.addEventListener('click', () => removeIndicator(parseInt(btn.dataset.ioc), parseInt(btn.dataset.report)));
  });

  document.querySelectorAll('.mod-approve-btn').forEach(btn => {
    btn.addEventListener('click', () => approve(parseInt(btn.dataset.id), btn.dataset.sev));
  });

  document.querySelectorAll('.mod-dismiss-btn').forEach(btn => {
    btn.addEventListener('click', () => dismiss(parseInt(btn.dataset.id)));
  });
}

// ── Actions ────────────────────────────────────────────────────────────────────

async function approve(id, severity) {
  setCardBusy(id, true);

  const { error } = await getDb()
    .from('reports')
    .update({
      confidence:  'moderator_confirmed',
      severity,
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id,
    })
    .eq('id', id);

  if (error) {
    setCardStatus(id, `Error: ${error.message}`, false);
    setCardBusy(id, false);
    return;
  }

  animateCardOut(id, 'Approved — report is now live on the community feed.');
  adjustCount(activeTab, -1);
}

async function removeIndicator(attributeId, reportId) {
  const tag = document.getElementById(`ioc-${attributeId}`);
  if (!tag) return;
  tag.querySelector('button').disabled = true;

  const { data, error } = await getDb()
    .from('attributes')
    .delete()
    .eq('id', attributeId)
    .select('id');

  // Without a delete policy the database removes nothing and reports no error
  if (error || !data?.length) {
    tag.querySelector('button').disabled = false;
    setCardStatus(reportId, error
      ? `Error: ${error.message}`
      : 'Could not remove the indicator. Apply migration 009 (moderator delete policy) in Supabase.', false);
    return;
  }

  const row = tag.closest('.ioc-row');
  tag.remove();
  if (row && !row.querySelector('.mod-ioc-tag')) row.remove();
}

async function dismiss(id) {
  if (!confirm('Dismiss this report? It will not be published.')) return;
  setCardBusy(id, true);

  const { error } = await getDb()
    .from('reports')
    .update({
      confidence:  'dismissed',
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id,
    })
    .eq('id', id);

  if (error) {
    setCardStatus(id, `Error: ${error.message}`, false);
    setCardBusy(id, false);
    return;
  }

  animateCardOut(id, 'Dismissed.');
  adjustCount(activeTab, -1);
}

// ── Card helpers ───────────────────────────────────────────────────────────────

function setCardBusy(id, busy) {
  document.getElementById(`card-${id}`)?.querySelectorAll('button').forEach(b => { b.disabled = busy; });
}

function setCardStatus(id, msg, ok) {
  const el = document.getElementById(`status-${id}`);
  if (!el) return;
  el.textContent = msg;
  el.style.color = ok ? 'var(--teal)' : 'var(--accent-strong)';
}

function animateCardOut(id, msg) {
  setCardStatus(id, msg, true);
  const card = document.getElementById(`card-${id}`);
  if (!card) return;
  setTimeout(() => {
    const h = card.offsetHeight;
    card.style.transition    = 'opacity 350ms ease, max-height 420ms ease, margin 420ms ease, padding 420ms ease';
    card.style.opacity       = '0';
    card.style.maxHeight     = h + 'px';
    card.style.overflow      = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      card.style.maxHeight    = '0';
      card.style.marginBottom = '0';
      card.style.paddingTop   = '0';
      card.style.paddingBottom = '0';
      setTimeout(() => card.remove(), 440);
    }));
  }, 1400);
}

function adjustCount(tab, delta) {
  const isUnreviewed = tab === 'unreviewed';
  const statId = isUnreviewed ? 'stat-unreviewed' : 'stat-community';
  const tabId  = isUnreviewed ? 'tab-count-unreviewed' : 'tab-count-community';
  for (const id of [statId, tabId]) {
    const el = document.getElementById(id);
    if (el) el.textContent = Math.max(0, parseInt(el.textContent) + delta);
  }
}

// ── Utilities ──────────────────────────────────────────────────────────────────

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function timeAgo(iso) {
  const ms    = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(ms / 60_000);
  const hours = Math.floor(ms / 3_600_000);
  const days  = Math.floor(ms / 86_400_000);
  if (mins  <  1) return 'just now';
  if (mins  < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
