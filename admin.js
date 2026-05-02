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
      attributes ( type, value )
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
      </div>

      <div id="report-list" aria-live="polite">
        ${cardList(active)}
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
      document.getElementById('report-list').innerHTML = cardList(list);
      bindHandlers();
    });
  });

  bindHandlers();
}

function cardList(reports) {
  if (!reports.length) {
    return '<p style="color:var(--muted);padding:0.75rem 0;font-size:0.9rem">No reports in this queue.</p>';
  }
  return reports.map(reportCard).join('');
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

  const iocsByType = {};
  for (const a of (r.attributes || [])) {
    (iocsByType[a.type] ??= []).push(a.value);
  }
  const iocRows = Object.entries(iocsByType).map(([type, vals]) => `
    <div class="ioc-row">
      <span class="ioc-type-label">${esc(type)}</span>
      ${vals.slice(0, 4).map(v => `<span class="mod-ioc-tag">${esc(v)}</span>`).join('')}
      ${vals.length > 4 ? `<span class="ioc-more">+${vals.length - 4} more</span>` : ''}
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
